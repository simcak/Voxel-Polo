import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { DEG, clamp, lerp, pick, pitchOf, rand, randIn, scatterDirection, wrapAngle, yawOf } from '../core/math.js';
import { BRAINS } from './aiBrains.js';
import {
  bestShotHoop, heldStinger, incomingStinger, isProtectedWarden, leadDirection, pickStingerTarget, releaseStinger, sealGlint, stingerHoming,
  throwAt, throwStinger,
} from './actions.js';

const F = CONFIG.flight;
const SC = CONFIG.stingerCatch;
const AI = CONFIG.ai;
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
    ctx.events.on('stinger:catch', ({ rider, quality }) => rider.controller === 'ai' && (this.mem(rider).catchQuality = quality));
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
      if (!r.controllable || r.frozen) {
        i.yaw = i.pitch = i.throttle = 0;
        continue;
      }
      if (r.pinned) {
        this.penaltyShot(r, m, level, dt);
        continue;
      }
      m.penaltyAim = m.penaltyHoop = undefined;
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
      if (r.role === 'swatter') this.handleStingers(r, m, level, dt);
      this.steer(r, m.goal, dt);
    }
  }

  act(r, action) {
    const { ctx } = this;
    if (action.type === 'throw' && r.hasComet) throwAt(ctx, r, action.pos, action.vel, action.quality, action.quality, action.receiver);
    else if (action.type === 'shove') r.startShove(to.copy(action.target.pos).addScaledVector(action.target.vel, CONFIG.shove.time / 2).sub(r.pos)); // meet him mid-ram
    else if (action.type === 'reach') r.startReach(action.target);
    else if (action.type === 'trick') ctx.tricks.start(r, action.key);
  }

  /** Taking a penalty shot: turn to the least covered target, take aim for a moment, shoot. */
  penaltyShot(r, m, level, dt) {
    const i = r.intent;
    const hoop = (m.penaltyHoop ??= bestShotHoop(this.ctx, r.team));
    to.subVectors(hoop.pos, r.pos);
    const turn = F.yawRate * DEG * r.roleCfg.turn * dt;
    const tilt = F.pitchRate * DEG * dt;
    i.yaw = clamp(wrapAngle(yawOf(to) - r.yaw), -turn, turn);
    i.pitch = clamp(wrapAngle(pitchOf(to) - r.pitch), -tilt, tilt);
    m.penaltyAim ??= randIn(AI.penaltyAim);
    if ((m.penaltyAim -= dt) > 0 || !r.hasComet) return;
    const quality = randIn(level.shotQuality);
    throwAt(this.ctx, r, hoop.pos, ZERO, quality, quality);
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

  /**
   * Swatters react every frame. An incoming Stinger: raise the hands when it is about `ideal` seconds away
   * (off by up to the level's catchError). A caught one: tame it for a while (in a typing bubble), then throw it
   * at the most useful rival, or fail and let it break free.
   */
  handleStingers(r, m, level, dt) {
    const { ctx } = this;
    const held = heldStinger(ctx, r);
    if (held) {
      m.catchAt = undefined;
      if (m.tameTimer === undefined) {
        m.tameTimer = randIn(level.tameTime);
        r.shield = CONFIG.typing.bubble;
      }
      m.tameTimer -= dt;
      if (m.tameTimer > 0) return;
      m.tameTimer = undefined;
      r.shield = false;
      const target = pickStingerTarget(ctx, r);
      if (!target || Math.random() > level.tameSuccess) {
        releaseStinger(ctx, r, held, !!target);
        return;
      }
      const quality = randIn(level.stingerThrow) * (m.catchQuality ?? 1);
      const speed = lerp(SC.powerMin, SC.powerMax, quality);
      const dir = scatterDirection(leadDirection(held.pos, target.pos, target.vel, speed, false), (1 - quality) * AI.maxAimError * DEG);
      throwStinger(ctx, r, held, dir, speed, target, stingerHoming('bot', quality));
      return;
    }
    m.tameTimer = undefined;
    const incoming = incomingStinger(ctx, r);
    if (!incoming) {
      m.catchAt = undefined;
      return;
    }
    m.catchAt ??= SC.ideal + rand(-1, 1) * level.catchError;
    if (incoming.time <= m.catchAt && r.startCatch()) m.catchAt = undefined;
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
      let room = AI.personalSpace + closing * AI.swerveLead + (o.team !== r.team && isProtectedWarden(this.ctx, o) ? AI.wardenSpace : 0);
      if (o.team === r.team && (o.hasComet || r.hasComet)) room = Math.max(room, AI.carrierSpace); // do not crowd your carrier
      if (d < room) to.addScaledVector(away, (room - d) * AI.avoidPush);
    }
    // The target frames and the penalty benches are solid: swerve around them the same way.
    const gap = this.ctx.pitch.solidGap(r.pos, away) - CONFIG.physics.riderRadius;
    const rimRoom = AI.rimSpace + Math.max(0, -r.vel.dot(away)) * AI.swerveLead;
    if (gap < rimRoom) to.addScaledVector(away, (rimRoom - gap) * AI.avoidPush);
    if (r.pos.y < AI.lowFlight && to.y < 0) to.y *= AI.lowDive; // never dive into the ground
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
    i.pitch = clamp(wrapAngle(pitchTarget - r.pitch), -tilt, tilt);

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
    i.pitch = clamp(wrapAngle(clamp(pitchOf(away), -0.35, 0.35) - r.pitch), -tilt, tilt);
    const ahead = to.x * Math.sin(r.yaw) + to.z * Math.cos(r.yaw);
    i.throttle = clamp(ahead / 8, -1, 1);
    i.reverse = i.throttle < 0;
    i.strafe = r.speed > CONFIG.drift.minSpeed * 0.8 ? 0 : clamp(to.dot(r.right) / 3, -1, 1); // sidestep only when slow (no drifting)
    i.lift = clamp(to.y / 3, -1, 1);
    i.boost = false;
  }
}
