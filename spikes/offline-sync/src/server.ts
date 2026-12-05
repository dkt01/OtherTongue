import type { UserEvent } from './events.ts';
import { canonicalJson } from './hash.ts';
import { UUIDV7_RE } from './uuidv7.ts';

// ---------- Wire protocol (proposed) ----------
// POST /api/v1/sync/events            body PushRequest  -> PushResponse
// GET  /api/v1/sync/events?after=N&limit=M               -> PullResponse

export const MAX_PUSH_BATCH = 100;
export const MAX_PULL_LIMIT = 500;
export const MAX_EVENT_BYTES = 4096;

export interface PushRequest {
  events: UserEvent[];
}
export interface PushResponse {
  accepted: string[]; // newly stored
  duplicates: string[]; // already stored, identical; client treats as acknowledged
  rejected: { id: string; reason: string }[]; // permanent; client must not retry
}
export interface PullRequest {
  after: number; // cursor: highest serverSeq the client has
  limit: number;
}
export interface PullResponse {
  events: UserEvent[];
  cursor: number; // new high-water mark
  hasMore: boolean;
}

export interface SyncTransport {
  push(req: PushRequest): Promise<PushResponse>;
  pull(req: PullRequest): Promise<PullResponse>;
}

export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const fingerprint = (e: UserEvent) => {
  const { serverSeq: _ignored, ...rest } = e;
  return canonicalJson(rest);
};

/**
 * In-memory stand-in for the Rust API + PostgreSQL.
 * Each push is applied as one unit (one DB transaction in the real server).
 * serverSeq is per user and assigned under a per-user lock (see spike doc,
 * "Cursor safety"), so a pull never skips an event.
 */
export class StubServer {
  private users = new Map<string, { seq: number; log: UserEvent[] }>();
  private byId = new Map<string, { userId: string; fp: string }>();
  pushCalls = 0;
  pullCalls = 0;

  push(userId: string, req: PushRequest): PushResponse {
    this.pushCalls++;
    if (req.events.length > MAX_PUSH_BATCH) throw new HttpError(413, 'batch too large');
    const user = this.users.get(userId) ?? { seq: 0, log: [] };
    this.users.set(userId, user);
    const res: PushResponse = { accepted: [], duplicates: [], rejected: [] };

    for (const e of req.events) {
      const id = typeof e.id === 'string' ? e.id : '';
      if (!UUIDV7_RE.test(id)) {
        res.rejected.push({ id, reason: 'bad_id' });
        continue;
      }
      if (e.userId !== userId) {
        res.rejected.push({ id, reason: 'wrong_user' });
        continue;
      }
      if (new TextEncoder().encode(JSON.stringify(e)).byteLength > MAX_EVENT_BYTES) {
        res.rejected.push({ id, reason: 'too_large' });
        continue;
      }
      const fp = fingerprint(e);
      const seen = this.byId.get(id);
      if (seen) {
        // Same user + same content: a retry. Anything else: a client bug or an attack.
        if (seen.userId === userId && seen.fp === fp) res.duplicates.push(id);
        else res.rejected.push({ id, reason: 'id_conflict' });
        continue;
      }
      user.seq++;
      const { serverSeq: _drop, ...clean } = e;
      user.log.push({ ...structuredClone(clean), serverSeq: user.seq });
      this.byId.set(id, { userId, fp });
      res.accepted.push(id);
    }
    return res;
  }

  pull(userId: string, req: PullRequest): PullResponse {
    this.pullCalls++;
    const limit = Math.min(Math.max(1, req.limit), MAX_PULL_LIMIT);
    const log = this.users.get(userId)?.log ?? [];
    // log is sorted by serverSeq; a real server uses an index on (user_id, server_seq).
    const after = log.filter((e) => (e.serverSeq ?? 0) > req.after);
    const page = after.slice(0, limit);
    const cursor = page.length ? page[page.length - 1]!.serverSeq! : req.after;
    return { events: structuredClone(page), cursor, hasMore: after.length > page.length };
  }

  eventsFor(userId: string): UserEvent[] {
    return structuredClone(this.users.get(userId)?.log ?? []);
  }
}

/** Transport bound to one authenticated user. structuredClone simulates the wire. */
export function memoryTransport(server: StubServer, userId: string): SyncTransport {
  return {
    async push(req) {
      return structuredClone(server.push(userId, structuredClone(req)));
    },
    async pull(req) {
      return structuredClone(server.pull(userId, structuredClone(req)));
    },
  };
}

/**
 * Fault injection.
 * - 'request-lost': the request never reaches the server.
 * - 'response-lost': the server applies the request, then the response is lost.
 *   This is the hard case: the client does not know the batch was stored.
 */
export type Fault = 'ok' | 'request-lost' | 'response-lost';

export class FlakyTransport implements SyncTransport {
  offline = false;
  private inner: SyncTransport;
  private plan: Fault[];
  constructor(inner: SyncTransport, plan: Fault[] = []) {
    this.inner = inner;
    this.plan = plan;
  }
  setPlan(plan: Fault[]) {
    this.plan = plan;
  }
  private async run<T>(call: () => Promise<T>): Promise<T> {
    if (this.offline) throw new TypeError('Failed to fetch (offline)');
    const fault = this.plan.shift() ?? 'ok';
    if (fault === 'request-lost') throw new TypeError('Failed to fetch (request lost)');
    const res = await call();
    if (fault === 'response-lost') throw new TypeError('Failed to fetch (response lost)');
    return res;
  }
  push(req: PushRequest) {
    return this.run(() => this.inner.push(req));
  }
  pull(req: PullRequest) {
    return this.run(() => this.inner.pull(req));
  }
}
