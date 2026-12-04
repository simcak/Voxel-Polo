import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { DEG, clamp, lerp, pick, pitchOf, rand, randIn, wrapAngle, yawOf } from '../core/math.js';
import { BRAINS } from './aiBrains.js';
import { trickFor } from './Tricks.js';
import { bestShotSpot, fireMissile, isProtectedWarden, loadMissile, throwAt } from './actions.js';

const F = CONFIG.flight;
const AI = CONFIG.ai;
const AW = AI.warden;
const KEYS = Object.keys(CONFIG.controls.keys);
const DODGES = KEYS.filter((k) => CONFIG.tricks.list[k]?.dodge);
const FLAIR = KEYS.filter((k) => CONFIG.tricks.list[k]?.boost && !CONFIG.tricks.list[k].dodge);
const to = new THREE.Vector3();
const away = new THREE.Vector3();
const push = new THREE.Vector3();
const ZERO = new THREE.Vector3();

/**
 * Runs every bot: a role brain decides (at human-like reaction intervals),
 * the steering layer turns that goal into the same intent a player would produce.
 */
export class AIController {
  constructor(ctx) {
    this.ctx = ctx;
    this.memory = new Map();
  }

  reset() {
    this.memory.clear();
  }

  level() {
    return AI.levels[this.ctx.difficulty] ?? AI.levels[CONFIG.ai.difficulty];
  }

  mem(rider) {
    if (!this.memory.has(rider)) this.memory.set(rider, { think: rand(0, AI.thinkStart), goal: null, holdTime: 0, dodgeCooldown: 0 });
    return this.memory.get(rider);
  }

  update(dt) {
    const { ctx } = this;
    const level = this.level();
    for (const r of ctx.riders) {
      if (r.controller !== 'ai') continue;
      r.speedFactor = level.speed;
      const m = this.mem(r);
      const i = r.intent;
      i.strafe = i.lift = 0;
      i.boost = i.reverse = false;

      if (r.mode === 'walk') {
        this.walkToScooter(r, dt);
        continue;
      }
      this.loading(r, m, level, dt);
      this.climbing(r, m, level, dt);
      if (!r.controllable || r.frozen) {
        i.yaw = i.pitch = i.throttle = 0;
        continue;
      }
      if (r.pinned) {
        this.penaltyShot(r, m, level, dt);
        continue;
      }
      m.penaltyAim = m.penaltySpot = undefined;
      m.holdTime = r.hasComet ? m.holdTime + dt : 0;
      m.dodgeCooldown -= dt;
      m.think -= dt;
      if (m.think <= 0) {
        m.think = level.reaction * randIn(AI.thinkJitter);
        m.goal = BRAINS[r.role]?.(ctx, r, m, level) ?? null;
        if (m.goal?.action) this.act(r, m.goal.action);
        this.considerDodge(r, m, level);
        if (!r.hasComet && r.role !== 'warden' && Math.random() < AI.flairChance && FLAIR.length) ctx.tricks.start(r, pick(FLAIR));
      }
      this.steer(r, m.goal, dt);
    }
  }

  act(r, action) {
    const { ctx } = this;
    if (action.type === 'throw' && r.hasComet) throwAt(ctx, r, action.pos, action.vel, action.quality, action.quality, action.receiver);
    else if (action.type === 'shove') r.startShove(to.copy(action.target.pos).addScaledVector(action.target.vel, CONFIG.shove.time / 2).sub(r.pos), action.target); // meet him mid-ram
    else if (action.type === 'reach') r.startReach(action.target);
    else if (action.type === 'trick') ctx.tricks.start(r, action.key);
    else if (action.type === 'fire') fireMissile(ctx, r, action.target, 'bot');
  }

  /** Taking a penalty shot: turn to the least covered spot of the goal, take aim for a moment, shoot. */
  penaltyShot(r, m, level, dt) {
    const i = r.intent;
    const spot = (m.penaltySpot ??= bestShotSpot(this.ctx, r.team));
    to.subVectors(spot, r.pos);
    const turn = F.yawRate * DEG * r.roleCfg.turn * r.perf.handling * dt;
    const tilt = F.pitchRate * DEG * dt;
    i.yaw = clamp(wrapAngle(yawOf(to) - r.yaw), -turn, turn);
    i.pitch = clamp(wrapAngle(pitchOf(to) - r.pitch), -tilt, tilt);
    m.penaltyAim ??= randIn(AI.penaltyAim);
    if ((m.penaltyAim -= dt) > 0 || !r.hasComet) return;
    const quality = randIn(level.shotQuality);
    throwAt(this.ctx, r, spot, ZERO, quality, quality);
  }

  /** A gunner at a beacon "types the word" for a while (in a typing bubble): a missile, or the beacon is lost. */
  loading(r, m, level, dt) {
    const beacon = r.claiming;
    if (!beacon) {
      m.loadTimer = undefined;
      return;
    }
    m.loadTimer ??= randIn(level.loadTime);
    if ((m.loadTimer -= dt) > 0) return;
    m.loadTimer = undefined;
    const quality = randIn(level.loadQuality);
    loadMissile(this.ctx, r, beacon, Math.random() < level.loadSuccess, quality, quality);
  }

  /**
   * Hanging off its scooter after a hit, a bot climbs back on in its level's climbTime (the player types a word):
   * faster than the climb on its own (Rider.unstagger) by the difference.
   */
  climbing(r, m, level, dt) {
    if (!r.stagger) {
      m.climbRate = undefined;
      return;
    }
    m.climbRate ??= Math.max(0, 1 / randIn(level.climbTime) - 1 / r.staggerTime);
    r.climb(m.climbRate * dt);
  }

  walkToScooter(r, dt) {
    const i = r.intent;
    to.subVectors(r.scooterPos, r.pos);
    const turn = F.yawRate * DEG * dt;
    i.yaw = clamp(wrapAngle(yawOf(to) - r.yaw), -turn, turn);
    i.pitch = 0;
    i.throttle = Math.abs(wrapAngle(yawOf(to) - r.yaw)) < AI.walk.facing * DEG ? 1 : AI.walk.slow;
  }

  /** A rival missile closing in fast: a barrel roll, as often as the level dodges (a warden's roll keys are dives). */
  considerDodge(r, m, level) {
    const D = AI.dodge;
    const dodges = DODGES.filter((k) => CONFIG.tricks.list[trickFor(r, k)]?.dodge);
    if (m.dodgeCooldown > 0 || r.trick || !dodges.length || r.shield) return;
    for (const s of this.ctx.missiles) {
      if (s.team === r.team || !s.alive) continue;
      const d = s.pos.distanceTo(r.pos);
      if (d > D.range) continue;
      if (s.vel.dot(away.subVectors(r.pos, s.pos).normalize()) < D.closing) continue;
      m.dodgeCooldown = D.cooldown;
      if (Math.random() < level.dodgeChance) this.ctx.tricks.start(r, pick(dodges));
      return;
    }
  }

  steer(r, goal, dt) {
    const i = r.intent;
    if (!goal) {
      i.yaw = i.pitch = i.throttle = 0;
      return;
    }
    to.subVectors(goal.point, r.pos);
    const dist = to.length();

    // Personal space: do not fly through teammates or rivals (unless ramming). The faster two riders
    // close in, the earlier they swerve; a protected warden gets extra room (touching him is a foul).
    for (const o of this.ctx.riders) {
      if (o === r || o.mode !== 'fly' || goal.action?.target === o) continue;
      away.subVectors(r.pos, o.pos);
      const d = away.length();
      if (d < 0.01 || d > AI.avoidRange) continue;
      away.divideScalar(d);
      const closing = Math.max(0, -away.dot(push.subVectors(r.vel, o.vel)));
      let room = AI.personalSpace + closing * AI.swerveLead + (o.team !== r.team && isProtectedWarden(this.ctx, o) ? AI.wardenSpace : 0);
      if (o.team === r.team && (o.hasComet || r.hasComet)) room = Math.max(room, AI.carrierSpace); // do not crowd your carrier
      if (d < room) to.addScaledVector(away, (room - d) * AI.avoidPush);
    }
    // The goal frames and the penalty benches are solid: swerve around them the same way.
    const gap = this.ctx.pitch.solidGap(r.pos, away) - CONFIG.physics.riderRadius;
    const rimRoom = AI.rimSpace + Math.max(0, -r.vel.dot(away)) * AI.swerveLead;
    if (gap < rimRoom) to.addScaledVector(away, (rimRoom - gap) * AI.avoidPush);
    if (r.pos.y < AI.lowFlight && to.y < 0) to.y *= AI.lowDive; // never dive into the ground
    if (goal.face && dist < AI.hoverRange) {
      this.hover(r, goal, dt);
      return;
    }

    const yawTarget = yawOf(to);
    let pitchTarget = clamp(pitchOf(to), AI.pitchLimits[0] * DEG, AI.pitchLimits[1] * DEG);
    const secondsToGround = r.vel.y < 0 ? (r.pos.y - F.minAltitude) / -r.vel.y : Infinity;
    if (secondsToGround < AI.pullUp.seconds) pitchTarget = Math.max(pitchTarget, AI.pullUp.pitch * DEG); // pull up before crashing
    const turn = F.yawRate * DEG * r.roleCfg.turn * r.perf.handling * dt;
    const tilt = F.pitchRate * DEG * dt;
    const facing = Math.abs(wrapAngle(yawTarget - r.yaw));
    i.yaw = clamp(wrapAngle(yawTarget - r.yaw), -turn, turn);
    i.pitch = clamp(wrapAngle(pitchTarget - r.pitch), -tilt, tilt);

    const cruise = r.roleCfg.idleSpeed === 0 ? AI.hoverThrottle : 0; // hovering roles need throttle to move at all
    let throttle = { hover: -1, cruise, max: 1, boost: 1 }[goal.speed] ?? 0;
    const arrive = goal.arrive ?? AI.arrive;
    if (arrive > 0) {
      if (dist < arrive) throttle = -1;
      else if (dist < arrive + AI.arriveRamp) throttle = Math.min(throttle, lerp(-1, throttle, (dist - arrive) / AI.arriveRamp));
    }
    if (facing > AI.turnBrake.angle * DEG) throttle = Math.min(throttle, AI.turnBrake.throttle); // brake to turn around tighter
    i.throttle = throttle;
    const B = AI.boost;
    i.boost = goal.speed === 'boost' && r.boost > B.min && facing < B.facing * DEG && dist > B.distance && !r.roleCfg.boostAxes;
    i.lift = clamp(to.y / AI.climb.range, -1, 1) * AI.climb.share;
  }

  /**
   * Warden movement: keep facing `goal.face` and slide towards the goal point (already in `to`)
   * with forward/back, sidestep and climb, like a player hovering in front of his goal (boosting the slide for a save).
   */
  hover(r, goal, dt) {
    const H = AW.hover;
    const i = r.intent;
    away.subVectors(goal.face, r.pos);
    const turn = F.yawRate * DEG * r.roleCfg.turn * r.perf.handling * dt;
    const tilt = F.pitchRate * DEG * dt;
    i.yaw = clamp(wrapAngle(yawOf(away) - r.yaw), -turn, turn);
    i.pitch = clamp(wrapAngle(clamp(pitchOf(away), -H.pitch * DEG, H.pitch * DEG) - r.pitch), -tilt, tilt);
    const ahead = to.x * Math.sin(r.yaw) + to.z * Math.cos(r.yaw);
    i.throttle = clamp(ahead / H.forward, -1, 1);
    i.reverse = i.throttle < 0;
    i.strafe = clamp(to.dot(r.side) / H.side, -1, 1);
    i.lift = clamp(to.y / H.lift, -1, 1);
    i.boost = goal.speed === 'boost' && r.boost > AI.boost.min;
  }
}
