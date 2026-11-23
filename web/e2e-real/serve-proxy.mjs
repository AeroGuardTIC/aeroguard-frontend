// Real-stack E2E server: node e2e-real/serve-proxy.mjs <dir> <port> <backendOrigin>
// Serves the real-mode (http-dev) build and forwards /api/* to the backend unchanged (headers, cookies, Range),
// like the Angular dev proxy. Nothing is mocked here.
import { createServer, request } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';

const [dir, port, backend] = [process.argv[2], Number(process.argv[3] || 4501), new URL(process.argv[4] || 'http://localhost:5281')];
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.json': 'application/json', '.woff2': 'font/woff2' };

createServer(async (req, res) => {
  if (req.url.startsWith('/api/')) {
    const upstream = request({ host: backend.hostname, port: backend.port, method: req.method, path: req.url, headers: { ...req.headers, host: `${backend.hostname}:${backend.port}` } }, r => {
      res.writeHead(r.statusCode ?? 502, r.headers);
      r.pipe(res);
    });
    upstream.on('error', () => { if (!res.headersSent) res.writeHead(502); res.end(); });
    req.pipe(upstream);
    return;
  }
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const safe = normalize(path).split(sep).filter(s => s && s !== '..').join('/');
  const file = join(dir, safe || 'index.html');
  try {
    const b = await readFile(file);
    res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' });
    res.end(b);
  } catch {
    if (extname(safe)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': 'text/html' });
    res.end(await readFile(join(dir, 'index.html')));
  }
}).listen(port, () => console.log('real E2E server', dir, port, '->', backend.origin));
