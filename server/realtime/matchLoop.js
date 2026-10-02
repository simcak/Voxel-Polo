// @ts-check
// One tick of a match on the server (LAN room or ONLINE): simulate, then send each person their snapshot
// (the game's `snap`) with the time of day.
import { SERVER_CONFIG } from '../config.js';

const DAY_DIGITS = SERVER_CONFIG.lan.dayDigits;

/**
 * @param {import('../MatchHost.js').MatchHost} host
 * @param {number} elapsed seconds
 * @param {{ conn: { send: (msg: object) => void }, owner: number }[]} recipients
 * @param {number} dayTime 0..1
 */
export function tickMatch(host, elapsed, recipients, dayTime) {
  if (!host.tick(elapsed)) return;
  const base = { ...host.snapshotBase(), dt: Math.round(dayTime * DAY_DIGITS) / DAY_DIGITS };
  for (const { conn, owner } of recipients) conn.send({ ...host.snapshotFor(base, owner), t: 'snap' });
  host.clearPending();
}
