import { CONFIG } from '../config.js';

/**
 * The mocks are part of this build: dev.mjs defines __MOCKS__ true, build.mjs false, and esbuild drops the mock code
 * as dead. Keep `__MOCKS__` written out in each condition: through a variable esbuild would not see the branch is dead.
 */
export const mocksBuilt = () => typeof __MOCKS__ !== 'undefined' && __MOCKS__;

/** A development page asked for the mocks (`?mocks`): the frontend without the backend, whatever CONFIG says. */
const mocksAsked = () => typeof location !== 'undefined' && new URLSearchParams(location.search).has('mocks');

/** The page came from a SKYHOOP server: it adds this meta tag (the LAN server does it today). */
export const servedByServer = () => typeof document !== 'undefined' && !!document.querySelector('meta[name="skyhoop-lan"]');

/**
 * Where the economy and the shared world come from (in this order, see CONFIG.server):
 * 'server' (the page's own origin) · 'mock' · 'dev' (devOrigin, only on an http(s) page) · 'offline'.
 */
export function pickSource() {
  if (servedByServer()) return { kind: 'server', origin: location.origin };
  if (typeof __MOCKS__ !== 'undefined' && __MOCKS__ && (CONFIG.server.mocks || mocksAsked())) return { kind: 'mock', origin: null };
  if (typeof location !== 'undefined' && /^https?:$/.test(location.protocol)) return { kind: 'dev', origin: CONFIG.server.devOrigin };
  return { kind: 'offline', origin: null };
}

/** A websocket URL on an http(s) origin. */
export const wsUrl = (origin) => `${origin.replace(/^http/, 'ws')}${CONFIG.server.wsPath}`;

/**
 * REST over fetch: `{ method, path, body, headers }` → the server's ApiResponse. HTTP errors without a JSON envelope
 * (a server without the API, a timeout) become an ApiResponse with an error code too.
 */
export function httpTransport(origin, timeoutSec = CONFIG.server.timeout) {
  return async ({ method, path, body, headers = {}, timeout = timeoutSec }) => {
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), timeout * 1000);
    try {
      const res = await fetch(origin + path, {
        method,
        headers: body === undefined ? headers : { ...headers, 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: abort.signal,
      });
      const json = await res.json().catch(() => null);
      if (json && typeof json.ok === 'boolean') return json;
      const code = res.status === 401 ? 'UNAUTHORIZED' : res.status === 404 ? 'NOT_FOUND' : 'INTERNAL';
      return { ok: false, error: { code, message: res.statusText } };
    } finally {
      clearTimeout(timer);
    }
  };
}

/**
 * Opens a source: its REST transport, a factory of realtime sockets, and for the mocks their developer hooks.
 * Offline has neither.
 */
export async function openSource(source) {
  if (typeof __MOCKS__ !== 'undefined' && __MOCKS__ && source.kind === 'mock') {
    const { createMockBackend } = await import('./mock/index.js');
    const backend = createMockBackend();
    return { ...source, request: backend.request, openSocket: backend.openSocket, dev: backend.dev };
  }
  if (!source.origin) return { ...source, request: null, openSocket: null, dev: null };
  return { ...source, request: httpTransport(source.origin), openSocket: () => new WebSocket(wsUrl(source.origin)), dev: null };
}
