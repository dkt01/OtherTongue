// The stand-in API and pack server of the TalkBack tests. The browser tests serve a course with
// `page.route`, which the phone cannot use, so this server gives the phone the same things over
// `adb reverse`. It runs in the Playwright worker (fixtures.ts), and the preview server forwards
// /api and /packs to it (preview.config.ts). The service worker never answers a path under /api.
// - /api/sr/sign-in: a page that names the signed-in user of the e2e build
//   (src/lib/auth/e2e-user.ts). No server knows that user.
// - /api/sr/clear: tells the browser to delete the data and the service worker of this origin.
//   Each test starts with it (fixtures.ts).
// - /packs/te-core/…: the course of `serve`.
// - /api/v1/sync/events (docs/specs/sync.md): GET gives the saved progress of `serve`, like the
//   progress of another device. POST accepts each event of the app, and the server keeps none.
// Each other path under /api gets "live", as from apps/web/e2e/lib/api-stub.mjs.
import { createHash } from 'node:crypto';
import { createServer, type ServerResponse } from 'node:http';
import { text } from 'node:stream/consumers';
import { E2E_USER } from '../../e2e/lib/signed-in.ts';
import { payloadVersion } from '../../src/lib/events/payload';
import type { EventType, UserEvent } from '../../src/lib/events/types';
import { PACK_ID } from '../../src/lib/packs/id';

/** A row of a course: a lexeme, a note, a lesson, a unit or a track, with its `type`. */
export type Row = { type: string; id: string };

export interface SavedEvent {
  type: EventType;
  payload: Record<string, string>;
  occurredAt: Date;
}

export interface Content {
  course?: readonly Row[];
  /** The events that the learner saved before the test. */
  events?: readonly SavedEvent[];
}

/** The lists that `pack.json` keeps next to `items`, by the row type that the installer adds. */
const LISTS = { track: 'tracks', unit: 'units', lesson: 'lessons', note: 'notes' } as const;

/** `manifest.json` and `pack.json` of one version of the pack, with no files. */
function buildPack(rows: readonly Row[], version: number) {
  const items = rows.filter((row) => !Object.hasOwn(LISTS, row.type));
  const lists = Object.entries(LISTS).map(([type, list]) => [
    list,
    rows.filter((row) => row.type === type).map((row) => ({ ...row, type: undefined })),
  ]);
  const identity = { packId: PACK_ID, version, schemaVersion: 1 };
  const pack = JSON.stringify({ ...identity, items, ...Object.fromEntries(lists) });
  const manifest = JSON.stringify({
    ...identity,
    minAppVersion: '0.1.0',
    byteLength: Buffer.byteLength(pack),
    sha256: createHash('sha256').update(pack).digest('hex'),
    itemCount: items.length,
    files: [],
  });
  return { manifest, pack };
}

const storedEvent = (event: SavedEvent, index: number): UserEvent => ({
  id: `00000000-0000-7000-8000-${String(index + 1).padStart(12, '0')}`,
  userId: E2E_USER.userId,
  // Another device of the same learner.
  deviceId: '00000000-0000-4000-8000-0000000000d1',
  type: event.type,
  v: payloadVersion(event.type, event.payload),
  occurredAt: event.occurredAt.toISOString(),
  payload: event.payload,
  serverSeq: index + 1,
});

const SIGN_IN = `<!doctype html><title>Test sign-in</title><p>Signed in.</p>
<script>localStorage.setItem('otE2eUser', '${JSON.stringify(E2E_USER)}')</script>`;

function send(response: ServerResponse, type: string, body: string, status = 200, clear = false) {
  response.writeHead(status, {
    'Content-Type': type,
    'Cache-Control': 'no-store',
    ...(clear && { 'Clear-Site-Data': '"cache", "cookies", "storage"' }),
  });
  response.end(body);
}

export async function startStub(port: number) {
  let pack: ReturnType<typeof buildPack> | undefined;
  let events: UserEvent[] = [];
  // The app skips a version that it already has, so each course gets the next number.
  let version = 0;

  const server = createServer((request, response) => {
    const url = new URL(request.url ?? '/', 'http://localhost');
    if (url.pathname.startsWith('/packs/')) {
      if (!pack || !url.pathname.startsWith(`/packs/${PACK_ID}/`)) {
        return send(response, 'text/plain', 'No pack.', 404);
      }
      const manifest = url.pathname.endsWith('/manifest.json');
      return send(response, 'application/json', manifest ? pack.manifest : pack.pack);
    }
    if (url.pathname === '/api/v1/sync/events') {
      const answer = (body: object) => send(response, 'application/json', JSON.stringify(body));
      if (request.method === 'POST') {
        void text(request).then(
          (body) => {
            const sent = (JSON.parse(body) as { events: { id: string }[] }).events;
            answer({ accepted: sent.map((event) => event.id), duplicates: [], rejected: [] });
          },
          () => response.destroy(),
        );
        return;
      }
      const after = Number(url.searchParams.get('after'));
      const page = events.filter((event) => event.serverSeq! > after);
      return answer({ events: page, cursor: page.at(-1)?.serverSeq ?? after, hasMore: false });
    }
    if (url.pathname === '/api/sr/sign-in') return send(response, 'text/html', SIGN_IN);
    if (url.pathname === '/api/sr/clear') {
      return send(response, 'text/plain', 'Test data deleted.', 200, true);
    }
    return send(response, 'text/plain', 'live');
  });
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', resolve);
  });

  return {
    /** Replaces what the server gives from now on. */
    serve(content: Content) {
      pack = content.course && buildPack(content.course, ++version);
      events = (content.events ?? []).map(storedEvent);
    },
    close() {
      server.closeAllConnections();
      server.close();
    },
  };
}
