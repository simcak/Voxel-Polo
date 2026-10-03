import { CONFIG } from '../config.js';

const Q = CONFIG.quality;

/**
 * Picks the graphics quality: a level of CONFIG.quality.levels chosen in the settings, or 'auto': it starts at
 * `auto.start` and steps over every level, up while the frame rate (averaged over `auto.sample` seconds) stays above
 * `auto.up`, down when it drops below `auto.down`.
 */
export class Quality {
  constructor() {
    this.level = Q.auto.start;
    this.frames = 0;
    this.time = 0;
  }

  /** `choice`: 'auto' or a level id. Returns the level to draw at (renderScale, cityDetail, viewFar, …). */
  update(dt, choice) {
    const fixed = Q.levels.findIndex((l) => l.id === choice);
    if (fixed >= 0) {
      this.level = fixed;
      return Q.levels[fixed];
    }
    this.frames++;
    this.time += dt;
    if (this.time >= Q.auto.sample) {
      const fps = this.frames / this.time;
      if (fps > Q.auto.up && this.level < Q.levels.length - 1) this.level++;
      else if (fps < Q.auto.down && this.level > 0) this.level--;
      this.frames = 0;
      this.time = 0;
    }
    return Q.levels[this.level];
  }
}
