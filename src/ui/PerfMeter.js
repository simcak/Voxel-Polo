// Frame times and draw statistics in a corner of the page, only when its address has ?perf: for checking the game on a
// slow computer and for `npm run perf`. Tuned in CONFIG.ui.perf (how often the numbers refresh, how many frames count).
import { CONFIG } from '../config.js';
import { el } from './text.js';

const PF = CONFIG.ui.perf;

const percentile = (sorted, share) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))] ?? 0;

/**
 * Collects the time between frames, the time the page spends on a frame (CPU) and the draw calls and triangles of the
 * last frame (renderer.info, counted over every pass of PostFX). `summary()` is read by the performance test.
 */
export class PerfMeter {
  constructor(root, renderer) {
    this.enabled = new URLSearchParams(location.search).has(PF.param);
    if (!this.enabled) return;
    this.info = renderer.info;
    this.info.autoReset = false; // PostFX draws in several passes: count them all
    this.frames = [];
    this.cpu = [];
    this.wait = 0;
    this.node = root.appendChild(el('pre', { class: 'perf' }));
  }

  /** Before the frame is drawn. */
  begin() {
    if (this.enabled) this.info.reset();
  }

  /** After it: `interval` ms since the previous frame, `cpu` ms spent on this one, `quality` the level drawn at. */
  end(interval, cpu, quality) {
    if (!this.enabled) return;
    for (const [list, value] of [[this.frames, interval], [this.cpu, cpu]]) {
      list.push(value);
      if (list.length > PF.frames) list.shift();
    }
    this.quality = quality;
    this.wait -= interval / 1000;
    if (this.wait > 0) return;
    this.wait = PF.every;
    const s = this.summary();
    const T = CONFIG.ui.perf;
    this.node.textContent = [
      `${s.fps.toFixed(0)} ${T.fps} · ${T.quality} ${s.quality}`,
      `${T.frame} ${s.frame.toFixed(1)} / p95 ${s.p95.toFixed(1)} ms`,
      `${T.cpu} ${s.cpu.toFixed(1)} ms`,
      `${T.calls} ${s.calls} · ${T.triangles} ${(s.triangles / 1000).toFixed(0)}k`,
    ].join('\n');
  }

  /** Averages over the last `ui.perf.frames` frames. */
  summary() {
    const mean = (list) => list.reduce((a, b) => a + b, 0) / Math.max(1, list.length);
    const frame = mean(this.frames);
    return {
      fps: frame > 0 ? 1000 / frame : 0,
      frame,
      p95: percentile([...this.frames].sort((a, b) => a - b), 0.95),
      cpu: mean(this.cpu),
      calls: this.info.render.calls,
      triangles: this.info.render.triangles,
      quality: this.quality ?? '',
    };
  }
}
