// The stand-in API of the TalkBack tests. It answers like e2e/lib/api-stub.mjs, and
// `/api/sr/clear` tells the browser to delete the data and the service worker of this origin.
// The service worker never answers a path under /api.
import { createServer } from 'node:http';

createServer((request, response) => {
  const clear = request.url === '/api/sr/clear';
  response.writeHead(200, {
    'Content-Type': 'text/plain',
    'Cache-Control': 'no-store',
    ...(clear && { 'Clear-Site-Data': '"cache", "cookies", "storage"' }),
  });
  response.end(clear ? 'Test data deleted.' : 'live');
}).listen(Number(process.argv[2]), '127.0.0.1');
