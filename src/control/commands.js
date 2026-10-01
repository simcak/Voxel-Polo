import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { dropComet, fireMissile, loadMissile, throwAt, throwComet } from './actions.js';

// What a human player can do with the balls, as small serializable commands.
// The page runs them on its own Simulation in single-player; on the LAN the browser sends them
// to the server, which runs exactly the same code for that player's rider.
// Payloads hold plain numbers and arrays only: vectors are [x, y, z], riders are ids, beacons are indices.

const T = CONFIG.typing;
const v = (a) => new THREE.Vector3(a[0], a[1], a[2]);
const byId = (ctx, id) => (id === null || id === undefined ? null : ctx.riders.find((r) => r.id === id) ?? null);

export const COMMANDS = {
  /** Aimed throw: a direction and a speed (the page did the aiming). */
  throw(ctx, rider, { dir, speed, receiver }) {
    return throwComet(ctx, rider, v(dir).normalize(), speed, byId(ctx, receiver));
  },

  /** Pass or shot at a point with a quality (typed, or an assisted pass). */
  throwAt(ctx, rider, { point, vel, quality, power, receiver }) {
    const mate = byId(ctx, receiver);
    const target = mate ? mate.pos : v(point);
    const velocity = mate ? mate.vel : v(vel ?? [0, 0, 0]);
    return throwAt(ctx, rider, target, velocity, quality, power, mate, T.maxAimError);
  },

  /** A failed typed throw: the Comet slips out of the hands. */
  drop(ctx, rider) {
    dropComet(ctx, rider);
  },

  /** The word of the claimed beacon was typed (`success`, with its typing `quality` and `power`) or missed. */
  load(ctx, rider, { beacon, success, quality, power }) {
    return loadMissile(ctx, rider, ctx.beacons[beacon], !!success, Number(quality) || 0, Number(power) || 0);
  },

  /** Fire the next loaded missile at the rival `target` (locked on under the crosshair). */
  fire(ctx, rider, { target }) {
    return !!fireMissile(ctx, rider, byId(ctx, target), 'player');
  },
};

export function runCommand(ctx, rider, name, payload = {}) {
  const fn = COMMANDS[name];
  if (!fn || !rider) return undefined;
  return fn(ctx, rider, payload);
}
