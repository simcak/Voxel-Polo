// @ts-check
// The server: the game page at `/` (with the meta tag that tells it a server is behind it) and the realtime websocket on
// one port, and the clock of the LAN lobby, the ONLINE line-ups and their matches. No database: who flies is what each
// page says in its hello.
import { createServer as createHttpServer } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { SERVER_CONFIG } from './config.js';
import { fromRoot } from './lib/paths.js';
import { createHub } from './realtime/hub.js';

const C = SERVER_CONFIG.server;
const MS = 1000;
const OK = 200;
const NOT_FOUND = 404;

/** Builds the server without listening. */
export function createServer() {
  const page = fromRoot(C.page);
  const http = createHttpServer((req, res) => {
    if (req.method !== 'GET' || new URL(req.url ?? '/', 'http://x').pathname !== '/') {
      res.writeHead(NOT_FOUND).end();
      return;
    }
    if (!existsSync(page)) {
      res.writeHead(NOT_FOUND, { 'content-type': 'text/plain' }).end('dist/voxel-polo.html is missing: run `npm run build`.');
      return;
    }
    const html = readFileSync(page, 'utf8').replace('<head>', `<head>${C.lanMetaTag}`);
    res.writeHead(OK, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }).end(html);
  });
  const hub = createHub(http);
  let timer = null;
  return {
    http,
    hub,
    /** Starts listening and the clock. Resolves with the address. */
    listen(port = C.port, host = C.host) {
      return new Promise((resolve) => {
        http.listen(port, host, () => {
          let last = performance.now();
          timer = setInterval(() => {
            const now = performance.now();
            hub.tick((now - last) / MS);
            last = now;
          }, MS / C.tickHz);
          resolve(/** @type {import('node:net').AddressInfo} */ (http.address()));
        });
      });
    },
    close() {
      clearInterval(timer);
      hub.close();
      return new Promise((resolve) => http.close(() => resolve(undefined)));
    },
  };
}
