import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { rand } from '../core/math.js';
import { dropComet, sealGlint, swingBat, throwAt, throwComet } from './actions.js';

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

  swing(ctx, rider, { aim }) {
    return swingBat(ctx, rider, v(aim).normalize(), 1);
  },

  /** Typed swat, step 1: hold a Stinger in front of you while you type. */
  swatLock(ctx, rider, { stinger }) {
    const s = ctx.stingers[stinger];
    if (!s || s.lockedBy || !rider.ready || s.pos.distanceTo(rider.pos) > T.swatLockRadius * 1.5) return false;
    s.lockTo(rider);
    return true;
  },

  /** Typed swat failed: the Stinger wriggles free right next to you. */
  swatRelease(ctx, rider, { stinger }) {
    const s = ctx.stingers[stinger];
    if (s?.lockedBy !== rider) return;
    s.lockedBy = null;
    s.vel.set(rand(-8, 8), rand(-2, 6), rand(-8, 8));
  },

  /** Typed swat, step 2: launch it (a chosen rival gets a guided missile). */
  swatLaunch(ctx, rider, { stinger, dir, speed, target, turn }) {
    const s = ctx.stingers[stinger];
    if (s?.lockedBy !== rider) return false;
    rider.swing();
    s.launch(v(dir).normalize(), rider, speed, byId(ctx, target), turn);
    ctx.events.emit('bat', { rider, stinger: s });
    return true;
  },

  /** The tracker typed the code line (or failed). */
  code(ctx, rider, { success }) {
    sealGlint(ctx, rider, !!success);
  },
};

export function runCommand(ctx, rider, name, payload = {}) {
  const fn = COMMANDS[name];
  if (!fn || !rider) return undefined;
  return fn(ctx, rider, payload);
}
