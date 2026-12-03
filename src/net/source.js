import { CONFIG } from '../config.js';

/** The page came from a Voxel Polo server: it adds this meta tag (server/lan.mjs). */
export const servedByServer = () => typeof document !== 'undefined' && !!document.querySelector('meta[name="voxel-polo-lan"]');

/**
 * The server for LAN and ONLINE (in this order, see CONFIG.server): 'server' (the page's own origin) · 'offline' (the
 * dist file opened from the disk: SOLO only) · 'dev' (a page on one of `devHosts`: devOrigin) · 'web' (any other http(s)
 * page, e.g. GitHub Pages: publicOrigin, SOLO only while it is null).
 */
export function pickSource() {
  if (servedByServer()) return { kind: 'server', origin: location.origin };
  if (typeof location === 'undefined' || !/^https?:$/.test(location.protocol)) return { kind: 'offline', origin: null };
  if (CONFIG.server.devHosts.includes(location.hostname)) return { kind: 'dev', origin: CONFIG.server.devOrigin };
  return { kind: 'web', origin: CONFIG.server.publicOrigin };
}

/** A websocket URL on an http(s) origin. */
export const wsUrl = (origin) => `${origin.replace(/^http/, 'ws')}${CONFIG.server.wsPath}`;
