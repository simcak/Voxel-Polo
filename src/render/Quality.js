import { CONFIG } from '../config.js';

const Q = CONFIG.quality;
const A = Q.auto;

/** The name of the graphics chip the browser draws with ('' when it keeps it to itself). */
export function gpuName(gl) {
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  return String((info && gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) || '');
}

/**
 * Picks the graphics quality: a level of CONFIG.quality.levels chosen in the settings, or 'auto': it starts at
 * `auto.start` (`auto.weakStart` on a chip of `auto.weak`, e.g. one built into a laptop's processor) and steps over
 * every level, up while the frame rate (averaged over `auto.sample` seconds) stays above `auto.up`, down when it drops
 * below `auto.down`. A level it had to step down from is too much for this computer: it never climbs back to it, so
 * the picture does not keep stuttering between two levels.
 */
export class Quality {
  constructor(gpu = '') {
    const weak = A.weak.some((name) => new RegExp(name, 'i').test(gpu));
    this.level = weak ? A.weakStart : A.start;
    this.frames = 0;
    this.time = 0;
    this.ceiling = Q.levels.length - 1;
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
    if (this.time >= A.sample) {
      const fps = this.frames / this.time;
      if (fps > A.up && this.level < this.ceiling) this.level++;
      else if (fps < A.down && this.level > 0) this.ceiling = --this.level;
      this.frames = 0;
      this.time = 0;
    }
    return Q.levels[this.level];
  }
}
