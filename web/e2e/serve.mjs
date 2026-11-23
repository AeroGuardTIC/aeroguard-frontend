// Static SPA server for E2E: node e2e/serve.mjs <dir> <port>. Mock-mode frontend only; never talks to a backend.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';

const [dir, port] = [process.argv[2], Number(process.argv[3] || 4400)];
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.json': 'application/json' };

createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const safe = normalize(path).split(sep).filter(s => s && s !== '..').join('/');
  const file = join(dir, safe || 'index.html');
  try {
    const b = await readFile(file);
    res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' });
    res.end(b);
  } catch {
    if (extname(safe)) { res.writeHead(404); return res.end(); }
    const b = await readFile(join(dir, 'index.html'));
    res.writeHead(200, { 'content-type': 'text/html' });
    res.end(b);
  }
}).listen(port, () => console.log('E2E server', dir, port));
