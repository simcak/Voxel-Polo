import * as THREE from 'three';
import { CONFIG } from '../config.js';
import {
  DEG, UP, clamp, lerp, approach, damp, dampFactor, wrapAngle, dirFromYawPitch, rightFromYaw, rand, yawOf,
} from '../core/math.js';

const F = CONFIG.flight;
const D = CONFIG.drift;
const B = CONFIG.bat;
const G = CONFIG.ground;
const SH = CONFIG.shove;
const RE = CONFIG.reach;
const desired = new THREE.Vector3();
const inward = new THREE.Vector3();
const flat = new THREE.Vector3();

/**
 * A player or bot. Controllers fill `intent`; the rider turns it into motion.
 * The same rules run for everyone, so AI and player play the same game.
 *
 * mode: 'fly' on the broom · 'down' fell off, dazed · 'walk' on foot to the broom
 *       'mount' climbing back on · 'bench' sitting out a foul
 */
export class Rider {
  constructor({ id, team, role, index, number, isPlayer, name, homeSide, events }) {
    Object.assign(this, { id, team, role, index, number, isPlayer, name, homeSide, events });
    this.roleCfg = CONFIG.roles[role];
    this.mass = this.roleCfg.mass ?? 1;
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
    this.turbo = { time: 0, speed: 0 };
    this.outside = false;             // beyond the flight boundary
    this.atHalfLine = false;          // a warden pushing against the centre line

    this.mode = 'fly';
    this.modeTime = 0;
    this.broomPos = new THREE.Vector3();
    this.benchSpot = new THREE.Vector3();
    this.stun = 0;
    this.recover = 0;                 // coasting without control (after a miss or a hard bump)
    this.invuln = 0;
    this.shield = false;              // typing bubble
    this.hasComet = false;

    this.cooldowns = { catch: 0, swing: 0, trick: 0, shove: 0, reach: 0 };
    this.swingTime = 0;
    this.shoveTime = 0;
    this.shoveDir = new THREE.Vector3();
    this.shoveHit = false;
    this.reachTime = 0;
    this.reachHit = false;
    this.reachTarget = null;
    this.trick = null;
    this.combo = 0;
    this.comboTimer = 0;
    this.trickRotation = new THREE.Euler();
    this.drift = { active: false, dir: 0, time: 0, stage: 0 };
    this.anim = { throw: 0, catch: 0, cheer: 0 };  // one-shot animation timers read by RiderView
    this.charge01 = 0;                // aimed-throw wind-up, set by the player controller
    this.turnRate = 0;
    this.intent = { yaw: 0, pitch: 0, throttle: 0, strafe: 0, lift: 0, boost: false, reverse: false };
    this.stats = { goals: 0, points: 0, passes: 0, steals: 0, saves: 0, hits: 0, stung: 0, tricks: 0, typed: 0, typedQuality: 0, falls: 0 };
  }

  get canCatch() {
    return this.roleCfg.catchRadius > 0;
  }

  /** On the broom and not stunned: can be hit, can catch. */
  get ready() {
    return this.mode === 'fly' && this.stun <= 0;
  }

  /** Ready and not coasting: responds to its controller. */
  get controllable() {
    return this.ready && this.recover <= 0;
  }

  get reaching() {
    return this.reachTime > 0;
  }

  /** Catch radius multiplier from reaching or a dive trick. */
  get catchMultiplier() {
    return Math.max(this.reaching ? RE.cometMultiplier : 1, this.trick?.def.reach ?? 1);
  }

  placeAt(pos, yaw) {
    this.pos.copy(pos);
    this.vel.set(0, 0, 0);
    this.yaw = yaw;
    this.pitch = 0;
    this.speed = 0;
    this.mode = 'fly';
    this.stun = this.recover = this.invuln = 0;
    this.shield = false;
    this.trick = null;
    this.trickRotation.set(0, 0, 0);
    this.drift.active = false;
    this.hasComet = false;
    dirFromYawPitch(yaw, 0, this.forward);
    rightFromYaw(yaw, this.right);
  }

  /** How much of the controller's turning gets through: none while stunned or off the broom, a little while coasting. */
  get turnAuthority() {
    if (this.mode === 'walk') return 1;
    if (this.mode !== 'fly' || this.stun > 0) return 0;
    return this.recover > 0 ? F.recoverTurn : 1;
  }

  /** Applies this frame's steering once (not per physics sub-step). A drift keeps carving by itself. */
  steer(frameDt) {
    const i = this.intent;
    const k = this.turnAuthority;
    if (k <= 0 || frameDt <= 0) {
      this.turnRate = damp(this.turnRate, 0, 8, Math.max(frameDt, 0));
      return;
    }
    let dYaw = i.yaw * k;
    if (this.drift.active) dYaw -= this.drift.dir * D.carve * DEG * frameDt;
    this.yaw = wrapAngle(this.yaw + dYaw);
    if (this.mode === 'fly') this.pitch = clamp(this.pitch + i.pitch * k, -F.maxPitch * DEG, F.maxPitch * DEG);
    else this.pitch = clamp(this.pitch + i.pitch, -0.6, 0.9); // on foot: only tilts the camera
    this.turnRate = damp(this.turnRate, dYaw / frameDt, 10, frameDt);
  }

  update(dt, pitch) {
    for (const k in this.cooldowns) this.cooldowns[k] = Math.max(0, this.cooldowns[k] - dt);
    for (const k in this.anim) this.anim[k] = Math.max(0, this.anim[k] - dt);
    this.invuln = Math.max(0, this.invuln - dt);
    this.swingTime = Math.max(0, this.swingTime - dt);
    this.recover = Math.max(0, this.recover - dt);
    this.turbo.time = Math.max(0, this.turbo.time - dt);
    if (this.reachTime > 0) {
      this.reachTime -= dt;
      if (this.reachTime <= 0 && !this.reachHit) {
        this.recover = RE.recover; // missed: coast for a moment
        this.events.emit('reach:miss', { rider: this });
      }
    }
    dirFromYawPitch(this.yaw, this.mode === 'fly' ? this.pitch : 0, this.forward);
    rightFromYaw(this.yaw, this.right);

    if (this.mode === 'fly') this.updateFlight(dt, pitch);
    else if (this.mode === 'walk') this.updateWalk(dt, pitch);
    else this.updateGrounded(dt);
  }

  updateFlight(dt, pitch) {
    const i = this.intent;
    const R = this.roleCfg;
    if (this.stun > 0) {
      this.stun -= dt;
      this.boosting = false;
      this.drift.active = false;
      this.speed = approach(this.speed, 0, F.brake * 0.3 * dt);
      this.vel.multiplyScalar(Math.max(0, 1 - 1.5 * dt));
      this.vel.y -= F.stunSink * dt;
    } else if (this.shoveTime > 0) {
      this.shoveTime -= dt;
      this.vel.lerp(desired.copy(this.shoveDir).multiplyScalar(SH.speed), dampFactor(20, dt));
      if (this.shoveTime <= 0 && !this.shoveHit) this.recover = SH.missRecover;
    } else if (this.recover > 0) {
      this.boosting = false;
      this.endDrift(false); // a bump or a miss breaks the slide
      this.vel.multiplyScalar(Math.max(0, 1 - 0.6 * dt)); // coast, no grip
      this.speed = this.vel.dot(this.forward);
    } else {
      let target;
      const idle = R.idleSpeed ?? F.cruiseSpeed;
      this.boosting = i.boost && this.boost > 0.01;
      if (this.boosting) {
        target = F.boostSpeed;
        this.boost = Math.max(0, this.boost - F.boostDrain * dt);
      } else if (i.throttle >= 0) {
        target = lerp(idle, F.maxSpeed, i.throttle);
      } else if (R.reverseSpeed && i.reverse && this.speed <= 0.5) {
        target = R.reverseSpeed * i.throttle; // negative: flying backwards
      } else {
        target = lerp(idle, F.hoverSpeed, -i.throttle);
      }
      target *= R.speed * this.speedFactor;
      if (this.turbo.time > 0) target = Math.max(target, this.turbo.speed);
      this.speed = approach(this.speed, target, (Math.abs(target) > Math.abs(this.speed) ? F.accel : F.brake) * dt);
      const grip = this.updateDrift(dt);
      const strafe = this.drift.active ? 0 : i.strafe; // while drifting, A/D is the drift key
      desired
        .copy(this.forward)
        .multiplyScalar(this.speed)
        .addScaledVector(this.right, strafe * F.strafeSpeed * (R.strafe ?? 1))
        .addScaledVector(UP, i.lift * F.climbSpeed);
      this.vel.lerp(desired, dampFactor(grip, dt));
    }
    this.cushion(dt);
    if (!this.boosting) this.boost = Math.min(1, this.boost + (R.boostRegen ?? F.boostRegen) * dt);
    this.pos.addScaledVector(this.vel, dt);
    this.constrain(pitch);
  }

  /**
   * Mario Kart style slide. Starts when the slide key (A/D) is held into a turn at speed,
   * then carves by itself (see steer) until the key is released: longer drifts give a stronger mini-turbo.
   * Returns the grip to use this step.
   */
  updateDrift(dt) {
    const d = this.drift;
    const i = this.intent;
    if (!d.active) {
      const turnRight = -this.turnRate / DEG; // deg/s, positive when turning right
      const into = i.strafe !== 0 && Math.sign(i.strafe) === Math.sign(turnRight);
      if (into && Math.abs(turnRight) > D.minTurnRate && this.speed > D.minSpeed && !this.trick) {
        Object.assign(d, { active: true, dir: Math.sign(i.strafe), time: 0, stage: 0 });
        this.events.emit('drift:start', { rider: this });
      }
      return F.grip;
    }
    d.time += dt;
    const stage = D.stages.filter((t) => d.time >= t).length;
    if (stage > d.stage) {
      d.stage = stage;
      this.events.emit('drift:stage', { rider: this, stage });
    }
    if (Math.sign(i.strafe) !== d.dir || this.speed < D.holdSpeed) {
      this.endDrift(true);
      return F.grip;
    }
    return D.grip;
  }

  /** Ends a drift; `reward` fires the mini-turbo earned so far. */
  endDrift(reward) {
    const d = this.drift;
    if (!d.active) return;
    d.active = false;
    if (reward && d.stage > 0) {
      this.turbo.speed = D.turboSpeed[d.stage - 1];
      this.turbo.time = D.turboTime[d.stage - 1];
      this.events.emit('drift:turbo', { rider: this, stage: d.stage });
    }
  }

  /** Near the grass the broom flares by itself, so only a steep, fast dive throws you off. */
  cushion(dt) {
    if (this.stun > 0 || this.vel.y >= 0 || this.pos.y >= G.cushionHeight) return;
    const k = 1 - clamp((this.pos.y - F.minAltitude) / (G.cushionHeight - F.minAltitude), 0, 1);
    this.vel.y = Math.min(0, this.vel.y + G.cushion * k * dt);
  }

  updateWalk(dt, pitch) {
    const i = this.intent;
    flat.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)).multiplyScalar(i.throttle).addScaledVector(this.right, i.strafe);
    if (flat.lengthSq() > 1) flat.normalize();
    this.vel.lerp(flat.multiplyScalar(G.walkSpeed), dampFactor(10, dt));
    this.pos.addScaledVector(this.vel, dt);
    this.pos.y = G.standHeight;
    pitch.clampInside(this.pos, 1);
    const dx = this.broomPos.x - this.pos.x;
    const dz = this.broomPos.z - this.pos.z;
    if (dx * dx + dz * dz < G.pickupRadius ** 2) {
      this.mode = 'mount';
      this.modeTime = G.mountTime;
      this.vel.set(0, 0, 0);
    }
  }

  updateGrounded(dt) {
    this.modeTime -= dt;
    this.vel.set(0, 0, 0);
    if (this.mode === 'bench') {
      this.pos.copy(this.benchSpot);
      if (this.modeTime <= 0) {
        this.takeOff(G.takeoffSpeed * 0.5);
        this.invuln = G.benchInvuln;
        this.events.emit('rider:unbenched', { rider: this });
      }
    } else if (this.mode === 'down' && this.modeTime <= 0) {
      // Get up facing the broom, so walking to it is just "hold W".
      this.mode = 'walk';
      this.pos.y = G.standHeight;
      this.yaw = yawOf(flat.set(this.broomPos.x - this.pos.x, 0, this.broomPos.z - this.pos.z));
      this.pitch = 0;
    } else if (this.mode === 'mount' && this.modeTime <= 0) {
      this.pos.set(this.broomPos.x, G.standHeight + 0.3, this.broomPos.z);
      this.takeOff(G.takeoffSpeed);
      this.events.emit('rider:mounted', { rider: this });
    }
  }

  takeOff(upSpeed) {
    this.mode = 'fly';
    this.speed = 0;
    this.pitch = 0.2;
    this.vel.set(0, upSpeed, 0);
  }

  /** Ground, ceiling, flight boundary and (for wardens) the centre line. */
  constrain(pitch) {
    if (this.pos.y < F.minAltitude) {
      if (this.stun > 0 || -this.vel.y > G.crashSpeed) {
        this.fall(pitch);
        return;
      }
      this.pos.y = F.minAltitude;
      if (this.vel.y < 0) this.vel.y = 0;
    }
    if (this.pos.y > pitch.bounds.top) {
      this.pos.y = pitch.bounds.top;
      if (this.vel.y > 0) this.vel.y = 0;
    }
    const r = pitch.boundsRatio(this.pos);
    this.outside = r > 1;
    this.atHalfLine = false;
    if (r > 1) {
      pitch.inwardNormal(this.pos, inward);
      const outwardSpeed = -this.vel.dot(inward);
      if (outwardSpeed > 0) this.vel.addScaledVector(inward, outwardSpeed * Math.min(1, (r - 1) * 20));
      this.vel.addScaledVector(inward, F.boundsPush * (r - 1) * 0.1);
      if (r > 1.1) pitch.clampInside(this.pos, 1.1);
    }
    if (this.roleCfg.ownHalfOnly) {
      const over = -this.pos.x * this.homeSide; // metres into the rival half
      if (over > 0) {
        if (this.vel.x * this.homeSide < 0) this.vel.x *= Math.max(0, 1 - over * 0.4);
        if (over > 3) this.pos.x = -3 * this.homeSide;
        this.atHalfLine = true;
      }
    }
  }

  /** Thrown off the broom: dazed, then walks to where the broom landed. */
  fall(pitch) {
    const slide = clamp(Math.hypot(this.vel.x, this.vel.z) * 0.35, G.broomSlide[0], G.broomSlide[1]);
    flat.set(this.vel.x, 0, this.vel.z);
    if (flat.lengthSq() < 0.01) flat.set(this.forward.x, 0, this.forward.z);
    flat.normalize();
    this.broomPos.set(this.pos.x + flat.x * slide, 0, this.pos.z + flat.z * slide);
    pitch.clampInside(this.broomPos, 0.97);
    this.broomYaw = rand(0, Math.PI * 2);
    this.mode = 'down';
    this.modeTime = G.dazeTime;
    this.stun = this.recover = this.shoveTime = this.reachTime = 0;
    this.shield = false;
    this.trick = null;
    this.trickRotation.set(0, 0, 0);
    this.drift.active = false;
    this.pos.y = 0.35;
    this.vel.set(0, 0, 0);
    this.speed = 0;
    this.pitch = 0;
    this.stats.falls++;
    this.events.emit('rider:fell', { rider: this });
  }

  /** Sent off for a foul: straight to the bench at the side of the pitch, facing the play. */
  sendToBench(spot, seconds) {
    this.mode = 'bench';
    this.modeTime = seconds;
    this.benchSpot.copy(spot);
    this.pos.copy(spot);
    this.vel.set(0, 0, 0);
    this.speed = 0;
    this.pitch = 0;
    this.yaw = yawOf(flat.set(-spot.x, 0, -spot.z));
    this.stun = this.recover = this.shoveTime = this.reachTime = 0;
    this.shield = false;
    this.trick = null;
    this.trickRotation.set(0, 0, 0);
    this.drift.active = false;
    this.turbo.time = 0;
  }

  stunBy(push, seconds = F.stunTime) {
    this.stun = seconds;
    this.trick = null;
    this.trickRotation.set(0, 0, 0);
    this.drift.active = false;
    this.shield = false;
    this.speed *= 0.3;
    this.vel.addScaledVector(push, F.knockback);
  }

  startShove(dir) {
    if (!this.controllable || this.cooldowns.shove > 0 || this.hasComet) return false;
    this.endDrift(false);
    this.shoveTime = SH.time;
    this.cooldowns.shove = SH.cooldown;
    this.shoveDir.copy(dir).normalize();
    this.shoveHit = false;
    this.events.emit('shove', { rider: this });
    return true;
  }

  startReach(target = null) {
    if (!this.controllable || this.cooldowns.reach > 0) return false;
    this.reachTime = RE.time;
    this.cooldowns.reach = RE.cooldown;
    this.reachHit = false;
    this.reachTarget = target;
    this.events.emit('reach', { rider: this });
    return true;
  }

  reachSucceeded() {
    this.reachHit = true;
    this.reachTime = 0;
  }

  handPosition(out) {
    const s = CONFIG.graphics.riderScale;
    return out
      .copy(this.pos)
      .addScaledVector(this.forward, 0.75 * s)
      .addScaledVector(this.right, 0.5 * s)
      .addScaledVector(UP, 0.5 * s);
  }

  swing() {
    this.swingTime = B.swingTime;
    this.cooldowns.swing = B.cooldown;
  }
}
