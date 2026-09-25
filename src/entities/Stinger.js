import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { dampFactor, randIn } from '../core/math.js';
import { createStinger } from '../render/models.js';
import { Ball } from './Ball.js';

const S = CONFIG.balls.stinger;
const aim = new THREE.Vector3();
const steer = new THREE.Vector3();

/**
 * Aggressive ball that hunts riders. Swatters can bat it: it then flies straight
 * as a projectile of their team for a moment ("launched").
 */
export class Stinger extends Ball {
  constructor(index) {
    super(createStinger(), S.radius, 0.8);
    this.index = index;
    this.target = null;
    this.retargetTimer = 0;
    this.launchTimer = 0;
    this.launchTeam = null;
    this.launchedBy = null;
    this.ignored = null;        // last victim, left alone for a moment
    this.ignoreTimer = 0;
    this.lockedBy = null;       // held in front of a swatter during a typed swat
    this.restTimer = 0;         // drifting after a hit
  }

  reset(pos) {
    this.pos.copy(pos);
    this.vel.set(0, 0, 0);
    this.target = null;
    this.retargetTimer = 0;
    this.launchTimer = 0;
    this.launchTeam = null;
    this.lockedBy = null;
    this.ignored = null;
    this.restTimer = 0;
  }

  get launched() {
    return this.launchTimer > 0;
  }

  /** Batted by `rider`: flies straight and only hurts the other team for a moment. */
  launch(dir, rider, speed = S.launchSpeed) {
    this.lockedBy = null;
    this.restTimer = 0;
    this.vel.copy(dir).multiplyScalar(speed);
    this.launchTimer = S.launchTime;
    this.launchTeam = rider.team;
    this.launchedBy = rider;
    this.target = null;
    this.retargetTimer = 0;
  }

  lockTo(rider) {
    this.lockedBy = rider;
    this.target = null;
  }

  bounceOff(rider) {
    this.ignored = rider;
    this.ignoreTimer = S.ignoreAfterHit;
    this.launchTimer = 0;
    this.launchTeam = null;
    this.target = null;
    this.restTimer = S.restAfterHit;
    this.vel.multiplyScalar(-0.4).y += 6;
  }

  update(dt, ctx) {
    this.ignoreTimer = Math.max(0, this.ignoreTimer - dt);
    this.mesh.rotation.x += dt * 5;
    this.mesh.rotation.y += dt * 3;

    const holder = this.lockedBy;
    if (holder) {
      if (!holder.ready) {
        this.lockedBy = null;
      } else {
        aim.copy(holder.pos).addScaledVector(holder.forward, 2.2).addScaledVector(holder.right, 1.3).y += 0.6;
        this.pos.lerp(aim, dampFactor(12, dt));
        this.vel.copy(holder.vel);
        return;
      }
    }

    if (this.launchTimer > 0) {
      this.launchTimer -= dt;
      if (this.launchTimer <= 0) this.launchTeam = null;
    } else if (this.restTimer > 0) {
      this.restTimer -= dt;
      this.vel.multiplyScalar(Math.max(0, 1 - 1.2 * dt));
    } else {
      this.retargetTimer -= dt;
      if (!this.target || this.retargetTimer <= 0 || !this.target.ready) this.chooseTarget(ctx);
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
      if (!r.ready || r.shield || d > S.maxTargetRange || (r === this.ignored && this.ignoreTimer > 0)) continue;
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
