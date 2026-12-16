// The dev server's half of the asset lab: lets the lab write a tweaked JSON file back into assets/. It exists
// only under `npm run dev` (a built page has no server, so the lab offers "Copy JSON" there). It writes nothing
// but JSON files that already exist under assets/.
//
//   GET  /__lab/ping                      -> { ok: true }
//   POST /__lab/save { path, data }       -> { ok: true, path } and assets/<path> rewritten in its own layout
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Plugin } from 'vite';
import { formatLike, savePath } from '../src/dev/lab/catalogue.ts';
import { isJson, isRecord } from '../src/guards.ts';

/** Write one JSON asset. Returns the path written, or throws with the reason. */
export function saveAsset(root: string, path: unknown, data: unknown): string {
  const rel = savePath(path);
  if (!rel) throw new Error('only .json files under assets/ can be saved');
  const file = resolve(root, 'assets', rel);
  if (!existsSync(file)) throw new Error(`assets/${rel} does not exist`);
  if (data === null || typeof data !== 'object' || !isJson(data)) throw new Error('the file must hold an object or a list');
  writeFileSync(file, formatLike(readFileSync(file, 'utf8'), data));
  return `assets/${rel}`;
}

export function labSave(root: string = process.cwd()): Plugin {
  return {
    name: 'spellhaven-lab-save',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__lab', (req, res) => {
        const send = (code: number, body: object): void => {
          res.statusCode = code;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify(body));
        };
        // only the lab page this server itself serves may write
        const origin = req.headers.origin;
        if (origin && new URL(origin).host !== req.headers.host) return send(403, { ok: false, error: 'wrong origin' });
        if (req.method === 'GET' && req.url === '/ping') return send(200, { ok: true });
        if (req.method !== 'POST' || req.url !== '/save') return send(404, { ok: false, error: 'not found' });
        let text = '';
        req.on('data', chunk => { text += chunk; });
        req.on('end', () => {
          try {
            const body: unknown = JSON.parse(text);
            if (!isRecord(body)) throw new Error('the request must be an object');
            send(200, { ok: true, path: saveAsset(root, body.path, body.data) });
          } catch (e) {
            send(400, { ok: false, error: e instanceof Error ? e.message : String(e) });
          }
        });
      });
    },
  };
}
