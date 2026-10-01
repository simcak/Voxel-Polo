import { CONFIG } from '../config.js';

const D = CONFIG.detail;

/**
 * Picks how much detail the cities get: a level of CONFIG.detail.levels chosen in the menu, or 'auto': it starts at
 * `auto.start` and steps up while the frame rate (averaged over `auto.sample` seconds) stays above `auto.up`, down
 * when it drops below `auto.down`.
 */
export class Quality {
  constructor() {
    this.level = D.auto.start;
    this.frames = 0;
    this.time = 0;
  }

  /** `choice`: 'auto' or a level id. Returns the radius (m) within which the cities get their details. */
  update(dt, choice) {
    const fixed = D.levels.findIndex((l) => l.id === choice);
    if (fixed >= 0) {
      this.level = fixed;
      return D.levels[fixed].radius;
    }
    this.frames++;
    this.time += dt;
    if (this.time >= D.auto.sample) {
      const fps = this.frames / this.time;
      if (fps > D.auto.up && this.level < D.levels.length - 1) this.level++;
      else if (fps < D.auto.down && this.level > 0) this.level--;
      this.frames = 0;
      this.time = 0;
    }
    return D.levels[this.level].radius;
  }
}
