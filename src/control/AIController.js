import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { DEG, clamp, lerp, pick, pitchOf, rand, randIn, wrapAngle, yawOf } from '../core/math.js';
import { BRAINS } from './aiBrains.js';
import { isProtectedWarden, pickBatTarget, sealGlint, swingBat, throwAt } from './actions.js';

const F = CONFIG.flight;
const B = CONFIG.bat;
const AI = CONFIG.ai;
const KEYS = Object.keys(CONFIG.controls.keys);
const DODGES = KEYS.filter((k) => CONFIG.tricks.list[k]?.dodge);
const FLAIR = KEYS.filter((k) => CONFIG.tricks.list[k]?.boost && !CONFIG.tricks.list[k].dodge);
const to = new THREE.Vector3();
const away = new THREE.Vector3();
const push = new THREE.Vector3();
const detour = new THREE.Vector3();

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
      if (r.controller !== 'ai') continue;
      r.speedFactor = r.role === 'tracker' ? Math.min(level.speed, AI.trackerSpeedCap) : level.speed;
      r.catchBonus = r.role === 'warden' ? level.wardenReach : 1;
      const m = this.mem(r);
      const i = r.intent;
      i.strafe = i.lift = 0;
      i.boost = i.reverse = false;
      if (m.codeTimer !== undefined && ctx.glint.heldBy !== r) m.codeTimer = undefined;

      if (r.mode === 'walk') {
        this.walkToBroom(r, dt);
        continue;
      }
      if (!r.controllable) {
        i.yaw = i.pitch = i.throttle = 0;
        continue;
      }
      if (ctx.glint.heldBy === r) {
        this.typeCode(r, m, level, dt);
        continue;
      }
      m.holdTime = r.hasComet ? m.holdTime + dt : 0;
      m.dodgeCooldown -= dt;
      m.think -= dt;
      if (m.think <= 0) {
        m.think = level.reaction * rand(0.8, 1.25);
        m.goal = BRAINS[r.role]?.(ctx, r, m, level) ?? null;
        if (m.goal?.action) this.act(r, m.goal.action);
        this.considerDodge(r, m, level);
        if (!r.hasComet && r.role !== 'warden' && Math.random() < AI.flairChance && FLAIR.length) ctx.tricks.start(r, pick(FLAIR));
      }
      if (r.role === 'swatter') this.reflexSwing(r, level);
      this.steer(r, m.goal, dt);
    }
  }

  act(r, action) {
    const { ctx } = this;
    if (action.type === 'throw' && r.hasComet) throwAt(ctx, r, action.pos, action.vel, action.quality, action.quality, action.receiver);
    else if (action.type === 'shove') r.startShove(to.subVectors(action.target.pos, r.pos));
    else if (action.type === 'reach') r.startReach(action.target);
    else if (action.type === 'trick') ctx.tricks.start(r, action.key);
  }

  /** A tracker holding the Glint "types the code": success depends on the difficulty. */
  typeCode(r, m, level, dt) {
    const i = r.intent;
    i.yaw = i.pitch = i.throttle = 0;
    if (m.codeTimer === undefined) {
      m.codeTimer = randIn(level.codeTime);
      r.shield = CONFIG.typing.bubble;
    }
    m.codeTimer -= dt;
    if (m.codeTimer <= 0) {
      m.codeTimer = undefined;
      sealGlint(this.ctx, r, Math.random() < level.codeSuccess);
    }
  }

  walkToBroom(r, dt) {
    const i = r.intent;
    to.subVectors(r.broomPos, r.pos);
    const turn = F.yawRate * DEG * dt;
    i.yaw = clamp(wrapAngle(yawOf(to) - r.yaw), -turn, turn);
    i.pitch = 0;
    i.throttle = Math.abs(wrapAngle(yawOf(to) - r.yaw)) < 1 ? 1 : 0.2;
  }

  /** Swatters react every frame: a Stinger in reach gets batted at the most useful rival. */
  reflexSwing(r, level) {
    if (r.cooldowns.swing > 0 || !r.controllable) return;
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
    if (m.dodgeCooldown > 0 || r.trick || !DODGES.length || r.shield) return;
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
    // Knocked out through a gate or down a pit: find the way back onto the pitch first.
    const back = this.ctx.pitch.routeInside(r.pos, detour);
    if (back) goal = { point: back, speed: 'max', arrive: 0 };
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
      if (d < 0.01 || d > 14) continue;
      away.divideScalar(d);
      const closing = Math.max(0, -away.dot(push.subVectors(r.vel, o.vel)));
      const room = AI.personalSpace + closing * AI.swerveLead + (o.team !== r.team && isProtectedWarden(this.ctx, o) ? 3 : 0);
      if (d < room) to.addScaledVector(away, (room - d) * 3);
    }
    if (r.pos.y < 5 && to.y < 0 && !back) to.y *= this.ctx.pitch.holeAt(r.pos) ? 0 : 0.3; // never dive into the ground or a pit
    if (goal.face && dist < AI.hoverRange) {
      this.hover(r, goal.face, dt);
      return;
    }

    const yawTarget = yawOf(to);
    let pitchTarget = clamp(pitchOf(to), -50 * DEG, 60 * DEG);
    const secondsToGround = r.vel.y < 0 ? (r.pos.y - F.minAltitude) / -r.vel.y : Infinity;
    if (secondsToGround < 1.1) pitchTarget = Math.max(pitchTarget, 0.2); // pull up before crashing
    const turn = F.yawRate * DEG * r.roleCfg.turn * dt;
    const tilt = F.pitchRate * DEG * dt;
    const facing = Math.abs(wrapAngle(yawTarget - r.yaw));
    i.yaw = clamp(wrapAngle(yawTarget - r.yaw), -turn, turn);
    i.pitch = clamp(pitchTarget - r.pitch, -tilt, tilt);

    const cruise = r.roleCfg.idleSpeed === 0 ? 0.55 : 0; // hovering roles need throttle to move at all
    let throttle = { hover: -1, cruise, max: 1, boost: 1 }[goal.speed] ?? 0;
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

  /**
   * Warden movement: keep facing `face` and slide towards the goal point (already in `to`)
   * with forward/back, sidestep and climb, like a player hovering with W A S D.
   */
  hover(r, face, dt) {
    const i = r.intent;
    away.subVectors(face, r.pos);
    const turn = F.yawRate * DEG * r.roleCfg.turn * dt;
    const tilt = F.pitchRate * DEG * dt;
    i.yaw = clamp(wrapAngle(yawOf(away) - r.yaw), -turn, turn);
    i.pitch = clamp(clamp(pitchOf(away), -0.35, 0.35) - r.pitch, -tilt, tilt);
    const ahead = to.x * Math.sin(r.yaw) + to.z * Math.cos(r.yaw);
    i.throttle = clamp(ahead / 8, -1, 1);
    i.reverse = i.throttle < 0;
    i.strafe = r.speed > CONFIG.drift.minSpeed * 0.8 ? 0 : clamp(to.dot(r.right) / 3, -1, 1); // sidestep only when slow (no drifting)
    i.lift = clamp(to.y / 3, -1, 1);
    i.boost = false;
  }
}
