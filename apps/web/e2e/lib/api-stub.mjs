// A stand-in for the API in the end-to-end tests. Every answer is a success with a new body,
// so a cache that keeps or replays an answer shows in the test. Playwright starts it
// (playwright.config.ts) and the preview server forwards /api to it.
import { createServer } from 'node:http';

const port = Number(process.argv[2]);
let count = 0;

createServer((_request, response) => {
  count += 1;
  response.writeHead(200, { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' });
  response.end(`live ${count}`);
}).listen(port, '127.0.0.1');
