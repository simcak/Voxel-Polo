import * as THREE from 'three';
import { CONFIG } from '../config.js';
import {
  DEG, TAU, UP, clamp, lerp, approach, damp, dampFactor, wrapAngle, dirFromYawPitch, rightFromYaw,
} from '../core/math.js';
import { createRider, createShadow, placeShadow } from '../render/models.js';

const F = CONFIG.flight;
const B = CONFIG.bat;
const SCALE = CONFIG.graphics.riderScale;
const desired = new THREE.Vector3();
const inward = new THREE.Vector3();

/**
 * A player or bot on a broom. Controllers fill `intent`; the rider turns it into motion.
 * The same physics runs for everyone, so AI and player play by identical rules.
 */
export class Rider {
  constructor({ id, team, role, index, isPlayer, name }) {
    Object.assign(this, { id, team, role, index, isPlayer, name });
    this.roleCfg = CONFIG.roles[role];
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.forward = new THREE.Vector3(0, 0, 1);
    this.right = new THREE.Vector3(-1, 0, 0);
    this.yaw = 0;
    this.pitch = 0;
    this.speed = 0;
    this.speedFactor = 1;             // AI difficulty scales this
    this.catchBonus = 1;              // AI wardens get a difficulty-based reach bonus
    this.boost = 0.4;
    this.boosting = false;
    this.outside = false;             // beyond the flight boundary
    this.stun = 0;
    this.invuln = 0;
    this.hasComet = false;
    this.cooldowns = { catch: 0, tackle: 0, swing: 0, grab: 0, trick: 0 };
    this.swingTime = 0;
    this.trick = null;
    this.combo = 0;
    this.comboTimer = 0;
    this.trickRotation = new THREE.Euler();
    this.intent = { yaw: 0, pitch: 0, throttle: 0, strafe: 0, lift: 0, boost: false };
    this.stats = { goals: 0, passes: 0, steals: 0, saves: 0, hits: 0, stung: 0, tricks: 0, typed: 0, typedQuality: 0 };

    // Visual-only state
    this.roll = 0;
    this.turnRate = 0;
    this.batAngle = 0;
    this.bobPhase = Math.random() * TAU;

    const model = createRider({ team, role, variant: id });
    this.mesh = model.root;
    this.body = model.body;
    this.cape = model.cape;
    this.bat = model.bat;
    this.shadow = createShadow(1.2);
  }

  get canCatch() {
    return this.roleCfg.catchRadius > 0;
  }

  get ready() {
    return this.stun <= 0;
  }

  placeAt(pos, yaw) {
    this.pos.copy(pos);
    this.vel.set(0, 0, 0);
    this.yaw = yaw;
    this.pitch = 0;
    this.speed = 0;
    this.stun = 0;
    this.invuln = 0;
    this.trick = null;
    this.trickRotation.set(0, 0, 0);
    this.hasComet = false;
    dirFromYawPitch(yaw, 0, this.forward);
    rightFromYaw(yaw, this.right);
  }

  /** Applies this frame's steering once (not per physics sub-step). */
  steer(frameDt) {
    const i = this.intent;
    if (this.stun > 0 || frameDt <= 0) {
      this.turnRate = damp(this.turnRate, 0, 8, frameDt);
      return;
    }
    this.yaw = wrapAngle(this.yaw + i.yaw);
    this.pitch = clamp(this.pitch + i.pitch, -F.maxPitch * DEG, F.maxPitch * DEG);
    this.turnRate = damp(this.turnRate, i.yaw / frameDt, 10, frameDt);
  }

  update(dt, pitch) {
    for (const k in this.cooldowns) this.cooldowns[k] = Math.max(0, this.cooldowns[k] - dt);
    this.invuln = Math.max(0, this.invuln - dt);
    this.swingTime = Math.max(0, this.swingTime - dt);
    dirFromYawPitch(this.yaw, this.pitch, this.forward);
    rightFromYaw(this.yaw, this.right);

    const i = this.intent;
    if (this.stun > 0) {
      this.stun -= dt;
      this.boosting = false;
      this.speed = approach(this.speed, 0, F.brake * 0.3 * dt);
      this.vel.multiplyScalar(Math.max(0, 1 - 1.5 * dt));
      this.vel.y -= 3 * dt;
    } else {
      let target;
      this.boosting = i.boost && this.boost > 0.01;
      if (this.boosting) {
        target = F.boostSpeed;
        this.boost = Math.max(0, this.boost - F.boostDrain * dt);
      } else if (i.throttle >= 0) {
        target = lerp(F.cruiseSpeed, F.maxSpeed, i.throttle);
      } else {
        target = lerp(F.cruiseSpeed, F.hoverSpeed, -i.throttle);
      }
      target *= this.roleCfg.speed * this.speedFactor;
      this.speed = approach(this.speed, target, (target > this.speed ? F.accel : F.brake) * dt);
      desired
        .copy(this.forward)
        .multiplyScalar(this.speed)
        .addScaledVector(this.right, i.strafe * F.strafeSpeed)
        .addScaledVector(UP, i.lift * F.climbSpeed);
      this.vel.lerp(desired, dampFactor(F.grip, dt));
    }
    if (!this.boosting) this.boost = Math.min(1, this.boost + F.boostRegen * dt);
    this.pos.addScaledVector(this.vel, dt);
    this.constrain(pitch);
  }

  /** Ground, ceiling and a soft wall around the flight ellipse. */
  constrain(pitch) {
    if (this.pos.y < F.minAltitude) {
      this.pos.y = F.minAltitude;
      if (this.vel.y < 0) this.vel.y = 0;
    }
    const top = CONFIG.pitch.bounds.top;
    if (this.pos.y > top) {
      this.pos.y = top;
      if (this.vel.y > 0) this.vel.y = 0;
    }
    const r = pitch.boundsRatio(this.pos);
    this.outside = r > 1;
    if (r > 1) {
      pitch.inwardNormal(this.pos, inward);
      const outwardSpeed = -this.vel.dot(inward);
      if (outwardSpeed > 0) this.vel.addScaledVector(inward, outwardSpeed * Math.min(1, (r - 1) * 20));
      this.vel.addScaledVector(inward, F.boundsPush * (r - 1) * 0.1);
      if (r > 1.1) pitch.clampInside(this.pos, 1.1);
    }
  }

  stunBy(push, seconds = F.stunTime) {
    this.stun = seconds;
    this.trick = null;
    this.trickRotation.set(0, 0, 0);
    this.speed *= 0.3;
    this.vel.addScaledVector(push, F.knockback);
  }

  handPosition(out) {
    return out
      .copy(this.pos)
      .addScaledVector(this.forward, 0.75 * SCALE)
      .addScaledVector(this.right, 0.5 * SCALE)
      .addScaledVector(UP, 0.5 * SCALE);
  }

  swing() {
    this.swingTime = B.swingTime;
    this.cooldowns.swing = B.cooldown;
  }

  syncMesh(time, dt) {
    const speed01 = clamp(this.speed / F.maxSpeed, 0, 1.5);
    const bob = Math.sin(time * 2.2 + this.bobPhase) * F.bob * Math.max(0, 1 - speed01);
    this.mesh.position.set(this.pos.x, this.pos.y + bob, this.pos.z);

    const bank = clamp(-this.turnRate * F.bankPerTurn, -F.maxBank * DEG, F.maxBank * DEG);
    this.roll = damp(this.roll, bank + this.intent.strafe * F.strafeBank * DEG, 6, dt);
    this.mesh.rotation.set(-this.pitch, this.yaw, this.roll, 'YXZ');

    if (this.stun > 0) this.body.rotation.set(time * 9, 0, time * 6);
    else this.body.rotation.copy(this.trickRotation);

    this.cape.rotation.x = 0.2 + Math.min(speed01, 1.2) * 1.05 + Math.sin(time * 14 + this.bobPhase) * 0.12 * (0.3 + speed01);

    if (this.bat) {
      const swinging = this.swingTime > 0;
      const target = swinging ? 1 : 0;
      this.batAngle = swinging ? 1 - this.swingTime / B.swingTime : damp(this.batAngle, target, 8, dt);
      this.bat.rotation.set(lerp(-0.7, 1.9, this.batAngle), 0, lerp(0.5, -0.2, this.batAngle));
    }
    placeShadow(this.shadow, this.pos);
  }
}
