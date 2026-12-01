// What a rider starts on purpose: the rocket start (Mario Kart style), the shove and the reach for the Comet.
// A part of Rider (entities/Rider.js adds these members to its prototype).

import { CONFIG } from '../../config.js';
import { clamp } from '../../core/math.js';

const SH = CONFIG.shove;
const CONTACT = 2 * CONFIG.physics.riderRadius;
const RE = CONFIG.reach;
const RS = CONFIG.match.rocketStart;

export const movesPart = {
  /** During the countdown: remembers how long before GO the throttle went down (and stayed down). */
  trackKickoff(pressed, timeToGo) {
    if (!pressed) this.kickoff.pressedAt = null;
    else if (this.kickoff.pressedAt === null) this.kickoff.pressedAt = timeToGo;
  },

  /** At GO: a well-timed throttle gives a turbo, holding it too early makes the jets splutter. */
  launchKickoff(kind = this.kickoffKind()) {
    this.kickoff.pressedAt = null;
    if (kind === 'perfect' || kind === 'good') {
      const k = kind === 'perfect' ? 0 : 1;
      this.turbo.speed = RS.turboSpeed[k];
      this.turbo.time = RS.turboTime[k] * this.perf.boost;
    } else if (kind === 'stall') {
      this.stall = RS.stallTime;
    }
    if (kind !== 'none') this.events.emit('kickoff', { rider: this, kind });
    return kind;
  },

  kickoffKind() {
    const t = this.kickoff.pressedAt;
    if (t === null) return 'none';
    if (t > RS.stallBefore) return 'stall';
    if (t <= RS.perfect[0] && t >= RS.perfect[1]) return 'perfect';
    if (t >= RS.good[1]) return 'good';
    return 'none';
  },

  /** A ram along `dir`; aimed at `target` it lasts until it should reach him, even when he flies away. */
  startShove(dir, target = null) {
    if (!this.controllable || this.cooldowns.shove > 0 || this.hasComet) return false;
    this.endDrift(false);
    this.shoveDir.copy(dir).normalize();
    this.shoveTime = target ? this.shoveDuration(target) : SH.time;
    this.cooldowns.shove = SH.cooldown;
    this.shoveHit = false;
    this.events.emit('shove', { rider: this });
    return true;
  },

  /** Seconds a ram needs to close the gap to `target` at ram speed, within shove.time … shove.maxTime. */
  shoveDuration(target) {
    const gap = Math.max(0, this.pos.distanceTo(target.pos) - CONTACT);
    const closing = SH.speed - target.vel.dot(this.shoveDir);
    return closing > 0 ? clamp(gap / closing, SH.time, SH.maxTime) : SH.maxTime;
  },

  startReach(target = null) {
    if (!this.controllable || this.cooldowns.reach > 0) return false;
    this.reachTime = RE.time;
    this.cooldowns.reach = RE.cooldown;
    this.reachHit = false;
    this.reachTarget = target;
    this.events.emit('reach', { rider: this });
    return true;
  },

  reachSucceeded() {
    this.report('reachSucceeded');
    this.reachHit = true;
    this.reachTime = 0;
  },

  handPosition(out) {
    const s = CONFIG.graphics.riderScale;
    return out
      .copy(this.pos)
      .addScaledVector(this.forward, 0.75 * s)
      .addScaledVector(this.right, 0.5 * s)
      .addScaledVector(this.up, 0.5 * s);
  },
};
