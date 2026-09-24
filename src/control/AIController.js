import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { DEG, clamp, lerp, pick, pitchOf, rand, wrapAngle, yawOf } from '../core/math.js';
import { BRAINS } from './aiBrains.js';
import { pickBatTarget, swingBat, throwAt, tryGrabGlint } from './actions.js';

const F = CONFIG.flight;
const B = CONFIG.bat;
const AI = CONFIG.ai;
const DODGES = Object.keys(CONFIG.tricks.list).filter((k) => CONFIG.tricks.list[k].dodge);
const FLAIR = Object.keys(CONFIG.tricks.list).filter((k) => !CONFIG.tricks.list[k].dodge);
const to = new THREE.Vector3();
const away = new THREE.Vector3();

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
    return AI.levels[this.ctx.settings.difficulty] ?? AI.levels.normal;
  }

  mem(rider) {
    if (!this.memory.has(rider)) this.memory.set(rider, { think: rand(0, 0.3), goal: null, holdTime: 0, dodgeCooldown: 0 });
    return this.memory.get(rider);
  }

  update(dt) {
    const { ctx } = this;
    const level = this.level();
    for (const r of ctx.riders) {
      if (r === ctx.player) continue;
      r.speedFactor = r.role === 'tracker' ? Math.min(level.speed, AI.trackerSpeedCap) : level.speed;
      r.catchBonus = r.role === 'warden' ? level.wardenReach : 1;
      const m = this.mem(r);
      m.holdTime = r.hasComet ? m.holdTime + dt : 0;
      m.dodgeCooldown -= dt;
      m.think -= dt;
      if (m.think <= 0 && r.ready) {
        m.think = level.reaction * rand(0.8, 1.25);
        m.goal = BRAINS[r.role]?.(ctx, r, m, level) ?? null;
        if (m.goal?.action) this.act(r, m.goal.action);
        this.considerDodge(r, m, level);
        if (!r.hasComet && Math.random() < AI.flairChance && FLAIR.length) ctx.tricks.start(r, pick(FLAIR));
      }
      if (r.role === 'swatter') this.reflexSwing(r, level);
      this.steer(r, m.goal, dt);
    }
  }

  act(r, action) {
    const { ctx } = this;
    if (action.type === 'throw' && r.hasComet) throwAt(ctx, r, action.pos, action.vel, action.quality);
    else if (action.type === 'grab' && Math.random() < action.chance) tryGrabGlint(ctx, r);
  }

  /** Swatters react every frame: a Stinger in reach gets batted at the most useful rival. */
  reflexSwing(r, level) {
    if (r.cooldowns.swing > 0 || !r.ready) return;
    for (const s of this.ctx.stingers) {
      if (s.lockedBy || (s.launched && s.launchTeam === r.team)) continue;
      if (s.pos.distanceTo(r.pos) > B.reach * 0.95) continue;
      if (away.subVectors(s.pos, r.pos).normalize().dot(r.forward) < -0.3) continue;
      const target = pickBatTarget(this.ctx, r);
      const dir = target ? new THREE.Vector3().subVectors(target.pos, s.pos).normalize() : r.forward.clone();
      swingBat(this.ctx, r, dir, level.batAccuracy);
      return;
    }
  }

  considerDodge(r, m, level) {
    if (m.dodgeCooldown > 0 || r.trick || !DODGES.length) return;
    for (const s of this.ctx.stingers) {
      const hunting = s.target === r || (s.launched && s.launchTeam !== r.team);
      if (!hunting) continue;
      const d = s.pos.distanceTo(r.pos);
      if (d > 10) continue;
      const closing = s.vel.dot(away.subVectors(r.pos, s.pos).normalize()) > 5;
      if (!closing) continue;
      m.dodgeCooldown = 0.8;
      if (Math.random() < level.dodgeChance) this.ctx.tricks.start(r, pick(DODGES));
      return;
    }
  }

  steer(r, goal, dt) {
    const i = r.intent;
    i.strafe = 0;
    i.boost = false;
    if (!goal || !r.ready) {
      i.yaw = i.pitch = i.lift = i.throttle = 0;
      return;
    }
    to.subVectors(goal.point, r.pos);
    const dist = to.length();

    // Personal space: do not fly through teammates or rivals.
    for (const o of this.ctx.riders) {
      if (o === r) continue;
      const d = o.pos.distanceTo(r.pos);
      if (d < 3 && d > 0.01) to.addScaledVector(away.subVectors(r.pos, o.pos).normalize(), (3 - d) * 3);
    }
    if (r.pos.y < 4 && to.y < 0) to.y *= 0.3;

    const yawTarget = yawOf(to);
    const pitchTarget = clamp(pitchOf(to), -60 * DEG, 60 * DEG);
    const turn = F.yawRate * DEG * r.roleCfg.turn * dt;
    const tilt = F.pitchRate * DEG * dt;
    const facing = Math.abs(wrapAngle(yawTarget - r.yaw));
    i.yaw = clamp(wrapAngle(yawTarget - r.yaw), -turn, turn);
    i.pitch = clamp(pitchTarget - r.pitch, -tilt, tilt);

    let throttle = { hover: -1, cruise: 0, max: 1, boost: 1 }[goal.speed] ?? 0;
    const arrive = goal.arrive ?? 3;
    if (arrive > 0) {
      if (dist < arrive) throttle = -1;
      else if (dist < arrive + 10) throttle = Math.min(throttle, lerp(-1, throttle, (dist - arrive) / 10));
    }
    if (facing > 1.6) throttle = Math.min(throttle, -0.4); // brake to turn around tighter
    i.throttle = throttle;
    i.boost = goal.speed === 'boost' && r.boost > 0.25 && facing < 0.5 && dist > 18;
    i.lift = clamp(to.y / 8, -1, 1) * 0.5;
  }
}
