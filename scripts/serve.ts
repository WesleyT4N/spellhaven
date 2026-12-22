// Serves a built page's folder over http on this machine, for the scripts and tests that open the build in a browser
// (drive, perf, the browser tests). The builds load their asset files by relative path with fetch, which a browser
// refuses for a page opened straight from disk (file://), so the page is opened from here instead.
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { gzipSync } from 'node:zlib';
import { basename, dirname, extname, resolve, sep } from 'node:path';

const TYPES: Partial<Record<string, string>> = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.glb': 'model/gltf-binary', '.ttf': 'font/ttf',
};

export interface Served {
  /** The page's address, such as http://127.0.0.1:41234/index.html. */
  url: string;
  close(): Promise<void>;
}

/** Serve the folder that holds `file` (a built index.html) and give the page's address. `zip` packs the page and its code for the trip, as a web host does. */
export async function serveBuild(file: string, zip = false): Promise<Served> {
  const root = dirname(resolve(file));
  const server = createServer((req, res) => {
    const path = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname);
    const full = resolve(root, `.${path}`);
    if (!full.startsWith(root + sep)) { res.writeHead(404).end(); return; }
    readFile(full).then(
      body => {
        const type = TYPES[extname(full)] ?? 'application/octet-stream', packed = zip && type.startsWith('text/');
        res.writeHead(200, { 'Content-Type': type, ...(packed ? { 'Content-Encoding': 'gzip' } : {}) }).end(packed ? gzipSync(body) : body);
      },
      () => { res.writeHead(404).end(); },
    );
  });
  await new Promise<void>(done => server.listen(0, '127.0.0.1', done));
  const address = server.address();
  if (address === null || typeof address === 'string') throw new Error('the page server has no port');
  const port = address.port;
  return {
    url: `http://127.0.0.1:${port}/${basename(file)}`,
    close: () => new Promise<void>(done => { server.closeAllConnections(); server.close(() => done()); }),
  };
}
