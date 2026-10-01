import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { randIn } from '../core/math.js';

const B = CONFIG.beacons;
const spot = new THREE.Vector3();

/**
 * A beacon over the pitch: 'hidden' while it waits to (re)appear, 'free' while it hangs there for the taking,
 * 'claimed' while the gunner who reached it first types its word (`timer` then counts down the server's patience).
 * Pure game logic: the Simulation (in the browser or on the LAN server) owns it, a LAN page only mirrors it.
 */
export class Beacon {
  constructor(index) {
    this.index = index;
    this.pos = new THREE.Vector3();
    this.reset();
  }

  /** Hidden, back after the first wait of a match. */
  reset() {
    this.state = 'hidden';
    this.claimedBy = null;
    this.timer = randIn(B.first);
  }

  get free() {
    return this.state === 'free';
  }

  claim(rider) {
    this.state = 'claimed';
    this.claimedBy = rider;
    this.timer = B.claimTimeout;
  }

  /** Used up (a missile loaded, or the word missed): hidden until it comes back somewhere else. */
  consume() {
    this.state = 'hidden';
    this.claimedBy = null;
    this.timer = randIn(B.respawn);
  }

  /** Gone for at least `seconds` (a penalty shot), then back somewhere else. */
  rest(seconds) {
    this.consume();
    this.timer = Math.max(this.timer, seconds);
  }

  /** Counts down; returns true when a hidden beacon appears again. */
  update(dt, ctx) {
    this.timer -= dt;
    if (this.state !== 'hidden' || this.timer > 0) return false;
    this.place(ctx);
    this.state = 'free';
    return true;
  }

  /** A random spot over the pitch, out of both creases, as far as it gets from the other beacons. */
  place(ctx) {
    const { pitch } = ctx;
    const limit = pitch.creaseX - B.creaseGap;
    let best = -1;
    for (let k = 0; k < B.tries; k++) {
      pitch.randomPoint(B.spread, B.height[0], B.height[1], spot);
      spot.x = Math.max(-limit, Math.min(limit, spot.x));
      let gap = Infinity;
      for (const b of ctx.beacons) if (b !== this && b.state !== 'hidden') gap = Math.min(gap, b.pos.distanceTo(spot));
      if (gap > best) {
        best = gap;
        this.pos.copy(spot);
      }
      if (gap >= B.apart) break;
    }
  }
}
