// Test and development static server. Not part of the product. Binds 127.0.0.1 only and serves a fixed allowlist.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8' };

function resolveRequest(urlPath) {
  if (urlPath === '/') return path.join(root, 'index.html');
  if (urlPath === '/app.css') return path.join(root, 'app.css');
  const m = /^\/src\/([A-Za-z0-9_-]+\.js)$/.exec(urlPath);
  return m ? path.join(root, 'src', m[1]) : null;
}

export function start(port = Number(process.env.PORT || process.argv[2] || 0)) {
  const server = http.createServer((req, res) => {
    const file = resolveRequest(new URL(req.url, 'http://x').pathname);
    if (!file || !fs.existsSync(file)) { res.writeHead(404, { 'Cache-Control': 'no-store' }); res.end('Not found'); return; }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)], 'Cache-Control': 'no-store' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve(server)));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const server = await start();
  console.log(`Serving at http://127.0.0.1:${server.address().port}`);
}
