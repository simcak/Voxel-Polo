import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { dropComet, releaseStinger, sealGlint, stingerHoming, throwAt, throwComet, throwStinger } from './actions.js';

// What a human player can do with the balls, as small serializable commands.
// The page runs them on its own Simulation in single-player; on the LAN the browser sends them
// to the server, which runs exactly the same code for that player's rider.
// Payloads hold plain numbers and arrays only: vectors are [x, y, z], riders and Stingers are ids.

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

  /** Throw the tamed Stinger at `target` (a clicked rival gets a guided missile), homing as good as `quality`. */
  stingerThrow(ctx, rider, { stinger, dir, speed, target, quality, clicked }) {
    const s = ctx.stingers[stinger];
    const rival = byId(ctx, target);
    const homing = rival ? stingerHoming(clicked ? 'clicked' : 'picked', quality) : null;
    return !!s && throwStinger(ctx, rider, s, v(dir).normalize(), speed, rival, homing);
  },

  /** Taming failed and the Stinger breaks free (`sting`), or the swatter was interrupted and it wriggles away. */
  stingerBreak(ctx, rider, { stinger, sting }) {
    const s = ctx.stingers[stinger];
    if (s) releaseStinger(ctx, rider, s, !!sting);
  },

  /** The tracker typed the code line (or failed). */
  code(ctx, rider, { success }) {
    sealGlint(ctx, rider, !!success);
  },

  /** After sealing the Glint: play on as `role` (only within the choice time, see Simulation.pickRole). */
  role(ctx, rider, { role }) {
    ctx.sim?.pickRole?.(rider, role);
  },
};

export function runCommand(ctx, rider, name, payload = {}) {
  const fn = COMMANDS[name];
  if (!fn || !rider) return undefined;
  return fn(ctx, rider, payload);
}
