import { CONFIG } from '../config.js';

const D = CONFIG.daylight;

/**
 * The time of day (0 midnight, 0.25 sunrise, 0.5 noon, 0.75 sunset) in one of the modes of CONFIG.daylight.modes:
 * running round in 'cycle', standing still in the others. Plain numbers, so the LAN server keeps one too.
 */
export class DayClock {
  constructor(mode = D.default) {
    this.mode = null;
    this.time = 0;
    this.set(mode);
  }

  /** Switches to `mode` (an unknown one falls back to the default); the same mode keeps its time running. */
  set(mode) {
    const id = D.modes[mode] ? mode : D.default;
    if (id === this.mode) return;
    this.mode = id;
    const m = D.modes[id];
    this.time = m.at ?? m.start;
  }

  get running() {
    return D.modes[this.mode].at === undefined && D.cycle > 0;
  }

  advance(seconds) {
    if (this.running) this.time = (this.time + seconds / D.cycle) % 1;
  }
}
