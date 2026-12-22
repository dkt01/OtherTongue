// The stand-in API of the TalkBack tests. It answers like apps/web/e2e/lib/api-stub.mjs, with two more
// paths. The service worker never answers a path under /api.
// - /api/sr/sign-in: a page that names the signed-in user of the e2e build
//   (src/lib/auth/e2e-user.ts). No server knows that user.
// - /api/sr/clear: tells the browser to delete the data and the service worker of this origin.
import { createServer } from 'node:http';
import { E2E_USER } from '../../e2e/lib/signed-in.ts';

const SIGN_IN = `<!doctype html><title>Test sign-in</title><p>Signed in.</p>
<script>localStorage.setItem('otE2eUser', '${JSON.stringify(E2E_USER)}')</script>`;

createServer((request, response) => {
  const signIn = request.url === '/api/sr/sign-in';
  const clear = request.url === '/api/sr/clear';
  response.writeHead(200, {
    'Content-Type': signIn ? 'text/html' : 'text/plain',
    'Cache-Control': 'no-store',
    ...(clear && { 'Clear-Site-Data': '"cache", "cookies", "storage"' }),
  });
  if (signIn) response.end(SIGN_IN);
  else response.end(clear ? 'Test data deleted.' : 'live');
}).listen(Number(process.argv[2]), '127.0.0.1');
