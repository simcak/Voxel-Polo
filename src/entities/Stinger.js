import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { dampFactor, randIn } from '../core/math.js';
import { Ball } from './Ball.js';

const S = CONFIG.balls.stinger;
const H = CONFIG.stingerCatch.homing;
const HOLD = { forward: 1.15, up: 0.5 }; // where a caught Stinger sits: in front of the chest (× rider scale)
const HOLD_FOLLOW = 12;          // how fast it settles into the hands
const aim = new THREE.Vector3();
const steer = new THREE.Vector3();
const axis = new THREE.Vector3();

/** Where a Stinger held by `rider` is: in both hands, in front of the chest. */
export function holdPoint(rider, out) {
  const s = CONFIG.graphics.riderScale;
  return out.copy(rider.pos).addScaledVector(rider.forward, HOLD.forward * s).setY(rider.pos.y + HOLD.up * s);
}

/**
 * Aggressive ball that hunts every rider. A swatter can catch it, tame it and throw it:
 * it then flies as a projectile of their team for a moment ("launched"), chasing the rival they aimed at.
 */
export class Stinger extends Ball {
  constructor(index) {
    super(S.radius);
    this.index = index;
    this.target = null;
    this.retargetTimer = 0;
    this.launchTimer = 0;
    this.launchTeam = null;
    this.launchedBy = null;
    this.ignored = null;        // last victim, left alone for a moment
    this.ignoreTimer = 0;
    this.heldBy = null;         // caught by a swatter, who is taming it
    this.restTimer = 0;         // drifting after a hit
    this.homingTarget = null;   // the rival a thrown Stinger chases
    this.homingRadius = Infinity; // its turning radius (m)
    this.homingGrip = false;    // keeps the lock through a barrel roll
  }

  reset(pos) {
    this.pos.copy(pos);
    this.vel.set(0, 0, 0);
    this.target = null;
    this.retargetTimer = 0;
    this.launchTimer = 0;
    this.launchTeam = null;
    this.heldBy = null;
    this.ignored = null;
    this.restTimer = 0;
    this.homingTarget = null;
  }

  get launched() {
    return this.launchTimer > 0;
  }

  /**
   * Thrown by `rider`: only hurts the other team for a while. With a `target` it chases that rival as
   * `homing` says ({ radius, grip }, see actions.stingerHoming); without one it flies straight.
   */
  launch(dir, rider, speed, target = null, homing = null) {
    this.heldBy = null;
    this.restTimer = 0;
    this.vel.copy(dir).multiplyScalar(speed);
    this.launchTimer = target ? H.time : S.launchTime;
    this.launchTeam = rider.team;
    this.launchedBy = rider;
    this.homingTarget = target;
    this.homingRadius = homing?.radius ?? Infinity;
    this.homingGrip = !!homing?.grip;
    this.target = null;
    this.retargetTimer = 0;
  }

  /**
   * Bends the flight towards where the homing target will be when it gets there, without losing speed.
   * A barrel roll (or anything else that makes the target untouchable) breaks the lock, unless it grips.
   */
  home(dt) {
    const t = this.homingTarget;
    if (!t) return;
    if (!t.ready || (t.invuln > 0 && !(this.homingGrip && t.trick?.def.dodge))) {
      this.homingTarget = null;
      return;
    }
    const speed = this.vel.length();
    if (speed < 1) return;
    aim.copy(t.pos).addScaledVector(t.vel, Math.min(H.maxLead, this.pos.distanceTo(t.pos) / speed)).sub(this.pos);
    if (aim.lengthSq() < 0.01) return;
    const angle = this.vel.angleTo(aim);
    const maxTurn = (speed / this.homingRadius) * dt;
    if (angle <= maxTurn) {
      this.vel.copy(aim).setLength(speed);
      return;
    }
    axis.crossVectors(this.vel, aim);
    if (axis.lengthSq() < 1e-8) return;
    this.vel.applyAxisAngle(axis.normalize(), maxTurn).setLength(speed);
  }

  /** Calms down for a while (a penalty shot): drifts to a stop and hunts nobody. */
  rest(seconds) {
    this.launchTimer = 0;
    this.launchTeam = null;
    this.homingTarget = null;
    this.target = null;
    this.restTimer = seconds;
  }

  /** Caught: it stays in the swatter's hands until it is thrown or breaks free. */
  holdBy(rider) {
    this.heldBy = rider;
    this.target = null;
    this.launchTimer = 0;
    this.launchTeam = null;
    this.homingTarget = null;
  }

  bounceOff(rider) {
    this.ignored = rider;
    this.ignoreTimer = S.ignoreAfterHit;
    this.launchTimer = 0;
    this.launchTeam = null;
    this.homingTarget = null;
    this.target = null;
    this.restTimer = S.restAfterHit;
    this.vel.multiplyScalar(-0.4).y += 6;
  }

  update(dt, ctx) {
    this.ignoreTimer = Math.max(0, this.ignoreTimer - dt);

    const holder = this.heldBy;
    if (holder) {
      if (!holder.ready) {
        this.heldBy = null;
      } else {
        this.pos.lerp(holdPoint(holder, aim), dampFactor(HOLD_FOLLOW, dt));
        this.vel.copy(holder.vel);
        return;
      }
    }

    if (this.launchTimer > 0) {
      this.launchTimer -= dt;
      this.home(dt);
      if (this.launchTimer <= 0) {
        this.launchTeam = null;
        this.homingTarget = null;
      }
    } else if (this.restTimer > 0) {
      this.restTimer -= dt;
      this.vel.multiplyScalar(Math.max(0, 1 - 1.2 * dt));
    } else {
      this.retargetTimer -= dt;
      const t = this.target;
      if (!t || this.retargetTimer <= 0 || !t.ready || t.untouchable) this.chooseTarget(ctx);
      if (this.target) {
        const close = this.pos.distanceTo(this.target.pos) < S.lungeRadius;
        aim.copy(this.target.pos).addScaledVector(this.target.vel, 0.35).sub(this.pos).normalize().multiplyScalar(close ? S.lungeSpeed : S.speed);
        steer.subVectors(aim, this.vel).clampLength(0, S.accel * dt);
        this.vel.add(steer);
      } else {
        this.vel.multiplyScalar(Math.max(0, 1 - 0.6 * dt));
      }
    }
    this.pos.addScaledVector(this.vel, dt);
    this.bounce(ctx.pitch, 0.9);
  }

  /** Weighted random pick: ball carriers, the human player and nearby riders are favoured. */
  chooseTarget(ctx) {
    const b = S.bias;
    const others = ctx.stingers.filter((s) => s !== this).map((s) => s.target);
    let total = 0;
    const weights = [];
    for (const r of ctx.riders) {
      const d = r.pos.distanceTo(this.pos);
      if (!r.ready || r.untouchable || d > S.maxTargetRange || (r === this.ignored && this.ignoreTimer > 0)) continue;
      let w = 1 / (1 + d / 30);
      if (r.isPlayer) w *= b.player;
      if (r.hasComet) w *= b.holder;
      if (r.role === 'tracker' && ctx.glint.active) w *= b.tracker;
      if (r.role === 'swatter') w *= b.swatter;
      if (others.includes(r)) w *= 0.35;
      weights.push([r, w]);
      total += w;
    }
    this.target = null;
    let roll = Math.random() * total;
    for (const [r, w] of weights) {
      roll -= w;
      if (roll <= 0) {
        this.target = r;
        break;
      }
    }
    this.retargetTimer = randIn(S.retargetEvery);
  }
}
