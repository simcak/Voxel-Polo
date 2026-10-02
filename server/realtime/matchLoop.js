// @ts-check
// One tick of a match on the server (the arena of a city): simulate, then send each person their snapshot
// (the game's `snap`) with the time of day of the world.
import { SERVER_CONFIG } from '../config.js';

const DAY_DIGITS = SERVER_CONFIG.world.dayDigits;

/** The time of day as it travels (world:snapshot dt, a match's snapshots). */
export const dayStamp = (time) => Math.round(time * DAY_DIGITS) / DAY_DIGITS;

/**
 * @param {import('./MatchHost.js').MatchHost} host
 * @param {number} elapsed seconds
 * @param {{ conn: { send: (msg: object) => void }, owner: number }[]} recipients
 * @param {number} dayTime 0..1
 */
export function tickMatch(host, elapsed, recipients, dayTime) {
  if (!host.tick(elapsed)) return;
  const base = { ...host.snapshotBase(), dt: dayStamp(dayTime) };
  for (const { conn, owner } of recipients) conn.send({ ...host.snapshotFor(base, owner), t: 'snap' });
  host.clearPending();
}
