import { CONFIG } from '../../config.js';

const MARGIN = CONFIG.detail.sightMargin;

/**
 * What of a city can be seen from inside its arena. From inside, the land shows only over the rim of the walls (the
 * shell's `roof`, as high all the way round). Everything outside (the parts and trees of the city, every vertex of its
 * ground) is added with its top: `slope` is the most any of it rises over the rim per metre out from the walls, as seen
 * from the walls. A sight line from inside that clears the rim climbs at least (rim − camera height) / (the way to the
 * rim); while that is steeper than `slope`, nothing outside is in sight and the land can be left out of the frame.
 * Exact geometry, no guessing: what it hides cannot be seen.
 */
export class Sight {
  /** `shell`: of the arena (arenas/shells.js): `base` (inside it is the arena), `widest`, `roof`. */
  constructor(shell) {
    this.base = shell.base;
    this.rim = shell.roof;
    this.reach = Math.max(shell.widest.a, shell.widest.b); // no part of the walls lies further from the middle
    this.slope = 0;
  }

  /** Something outside at (x, z) whose top is at height `top`, `half` metres across from (x, z) at most. */
  add(x, z, top, half) {
    if (top <= this.rim) return;
    const out = Math.hypot(x, z) - half - this.reach; // never further from the walls than this
    this.slope = out > 0 ? Math.max(this.slope, (top - this.rim) / out) : Infinity;
  }

  /** The camera at `p` sees nothing outside: inside the arena and low enough under the rim. */
  hides(p) {
    const { a, b } = this.base;
    if ((p.x / a) ** 2 + (p.z / b) ** 2 > 1) return false;
    return p.y < this.rim - (Math.hypot(p.x, p.z) + this.reach) * this.slope - MARGIN;
  }
}
