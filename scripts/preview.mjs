import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';

// Test the same dist at both / and /test-repo/ without a server-side SPA rewrite.
const directory = resolve('dist');
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};
createServer(async (req, res) => {
  try {
    let requestPath = decodeURIComponent(new URL(req.url ?? '/', 'http://localhost').pathname);
    if (requestPath === '/test-repo') {
      res.writeHead(308, { Location: '/test-repo/' });
      res.end();
      return;
    }
    if (requestPath.startsWith('/test-repo/')) requestPath = requestPath.slice('/test-repo'.length);
    const file = resolve(
      directory,
      '.' + requestPath + (requestPath.endsWith('/') ? 'index.html' : ''),
    );
    if (!file.startsWith(directory + sep)) {
      res.writeHead(403);
      res.end();
      return;
    }
    if (!(await stat(file)).isFile()) throw new Error('not found');
    res.writeHead(200, {
      'Content-Type': types[extname(file)] ?? 'application/octet-stream',
      'Cache-Control': 'no-store',
    });
    res.end(await readFile(file));
  } catch {
    res.writeHead(404);
    res.end('Not found');
  }
}).listen(4173, '127.0.0.1', () =>
  process.stdout.write('Production preview: http://127.0.0.1:4173\n'),
);
