import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { clamp } from '../core/math.js';
import { assistTarget } from './actions.js';

const T = CONFIG.typing;
const ZERO = new THREE.Vector3();
const dir = new THREE.Vector3();

/**
 * After a typed pass or shot: a short window to click the target under the crosshair.
 * Clicking late costs accuracy; not clicking at all falls back to the suggested target.
 */
export class AimWindow {
  constructor(ctx) {
    this.ctx = ctx;
    this.active = false;
    this.highlight = null;
    this.t = 0;
  }

  /**
   * candidates: [{ pos, vel, name? }]; fallback: the target used when nobody clicks; aimPoint(): the target under the
   * crosshair when no candidate is (the rival goal), or null.
   */
  open({ kind, candidates, fallback, aimPoint = null, power, onResolve }) {
    Object.assign(this, { active: true, kind, candidates, fallback, aimPoint, power, onResolve, t: 0, highlight: null });
    this.ctx.events.emit('aim:open', { kind, power });
  }

  get timeLeft01() {
    return this.active ? clamp(1 - this.t / T.aimWindow, 0, 1) : 0;
  }

  update(realDt) {
    if (!this.active) return;
    this.t += realDt;
    this.ctx.aimRay(dir);
    this.highlight = assistTarget(this.ctx.camera.position, dir, this.candidates, T.aimAssist);
    if (this.t >= T.aimWindow) this.resolve(this.fallback, true);
  }

  /** Click: the highlighted target, the goal under the crosshair, or the point in the sky under it. */
  click() {
    if (!this.active) return;
    const aimed = this.highlight ?? this.aimPoint?.();
    this.ctx.aimRay(dir);
    const free = { pos: this.ctx.camera.position.clone().addScaledVector(dir, T.freeAimDistance), vel: ZERO };
    this.resolve(aimed ?? free, false, !!aimed);
  }

  /** `clicked`: the player picked this target themselves. */
  resolve(target, timedOut, clicked = false) {
    const timing = timedOut ? T.timeoutPenalty : 1 - T.timingPenalty * clamp(this.t / T.aimWindow, 0, 1);
    const callback = this.onResolve;
    this.active = false;
    this.onResolve = null;
    this.highlight = null;
    this.ctx.events.emit('aim:close', { timedOut });
    callback?.(target, timing, { clicked });
  }

  cancel() {
    if (!this.active) return;
    this.active = false;
    this.onResolve = null;
    this.highlight = null;
    this.ctx.events.emit('aim:close', { timedOut: false, cancelled: true });
  }
}
