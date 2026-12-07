// Throwaway server for the KB-0 device check (bead OtherTongue-6l7.3).
// Serves index.html and writes each POST to /report to results.jsonl.
import { createServer } from 'node:http';
import { readFile, appendFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const dir = dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT ?? 8099);

createServer(async (req, res) => {
  if (req.method === 'POST' && req.url === '/report') {
    let body = '';
    for await (const chunk of req) body += chunk;
    await appendFile(join(dir, 'results.jsonl'), body.replace(/\n/g, ' ') + '\n');
    res.writeHead(204).end();
    return;
  }
  if (req.url === '/' || req.url === '/index.html') {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
    res.end(await readFile(join(dir, 'index.html')));
    return;
  }
  res.writeHead(404).end();
}).listen(port, () => console.log(`KB-0 page on http://localhost:${port}/`));
