import { CONFIG } from '../config.js';

/** The page came from a Voxel Polo server: it adds this meta tag (server/lan.mjs). */
export const servedByServer = () => typeof document !== 'undefined' && !!document.querySelector('meta[name="voxel-polo-lan"]');

/**
 * The server for LAN and ONLINE (in this order, see CONFIG.server): 'server' (the page's own origin) · 'dev' (devOrigin,
 * only on an http(s) page) · 'offline' (the dist file opened from the disk: SOLO only).
 */
export function pickSource() {
  if (servedByServer()) return { kind: 'server', origin: location.origin };
  if (typeof location !== 'undefined' && /^https?:$/.test(location.protocol)) return { kind: 'dev', origin: CONFIG.server.devOrigin };
  return { kind: 'offline', origin: null };
}

/** A websocket URL on an http(s) origin. */
export const wsUrl = (origin) => `${origin.replace(/^http/, 'ws')}${CONFIG.server.wsPath}`;
