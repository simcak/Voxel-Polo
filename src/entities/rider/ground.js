// A rider off the scooter or near the ground: the cushion over the ground, falling off, walking to the scooter,
// climbing back on, taking off, the trip to the bench after a foul.
// A part of Rider (entities/Rider.js adds these members to its prototype).

import * as THREE from 'three';
import { CONFIG } from '../../config.js';
import { clamp, dampFactor, easeInOut, rand, smoothstep, wrapAngle, yawOf } from '../../core/math.js';

const F = CONFIG.flight;
const G = CONFIG.ground;
const PH = CONFIG.physics;
const FOUL = CONFIG.rules.foul;
const KO = CONFIG.missiles.knock;
const flat = new THREE.Vector3();

export const groundPart = {
  /** Near the ground the scooter flares by itself, so only a steep, fast dive throws you off. */
  cushion(dt, pitch) {
    if (this.stun > 0 || this.tumbling || this.vel.y >= 0) return;
    const height = this.pos.y - pitch.groundAt(this.pos);
    if (height >= G.cushionHeight) return;
    const k = 1 - clamp((height - F.minAltitude) / (G.cushionHeight - F.minAltitude), 0, 1);
    this.vel.y = Math.min(0, this.vel.y + G.cushion * k * dt);
  },

  updateWalk(dt, pitch) {
    const i = this.intent;
    const speed = G.runSpeed * (pitch.inWater(this.pos) ? G.waterWalk : 1);
    flat.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)).multiplyScalar(i.throttle).addScaledVector(this.right, i.strafe);
    if (flat.lengthSq() > 1) flat.normalize();
    this.vel.lerp(flat.multiplyScalar(speed), dampFactor(G.runGrip, dt));
    this.pos.addScaledVector(this.vel, dt);
    pitch.confine(this.pos, this.vel);
    pitch.clearFlat(this.pos, PH.riderRadius);
    this.pos.y = pitch.groundAt(this.pos) + G.standHeight;
    const dx = this.scooterPos.x - this.pos.x;
    const dz = this.scooterPos.z - this.pos.z;
    if (dx * dx + dz * dz < G.pickupRadius ** 2) {
      this.mode = 'mount';
      this.modeTime = G.mountTime;
      this.vel.set(0, 0, 0);
    }
  },

  updateGrounded(dt, pitch) {
    this.modeTime -= dt;
    this.vel.set(0, 0, 0);
    if (this.mode === 'bench') {
      this.rideToBench(dt);
      if (this.modeTime <= 0) {
        this.takeOff(G.takeoffSpeed * 0.5);
        this.invuln = G.benchInvuln;
        this.events.emit('rider:unbenched', { rider: this });
      }
    } else if (this.mode === 'down' && this.modeTime <= 0) {
      // Get up facing the scooter, so walking to it is just "hold W".
      this.mode = 'walk';
      this.pos.y = pitch.groundAt(this.pos) + G.standHeight;
      this.yaw = yawOf(flat.set(this.scooterPos.x - this.pos.x, 0, this.scooterPos.z - this.pos.z));
      this.pitch = 0;
    } else if (this.mode === 'mount' && this.modeTime <= 0) {
      this.pos.set(this.scooterPos.x, this.scooterPos.y + G.standHeight + G.mountLift, this.scooterPos.z);
      this.takeOff(G.takeoffSpeed);
      this.events.emit('rider:mounted', { rider: this });
    }
  },

  takeOff(upSpeed) {
    this.mode = 'fly';
    this.speed = 0;
    this.pitch = 0.2;
    this.vel.set(0, upSpeed, 0);
  },

  /** Sent off: an arc through the air to the bench, turning to face the play at the end; then sitting on it. */
  rideToBench(dt) {
    const trip = this.benchTrip;
    const seated = yawOf(flat.set(-this.benchSpot.x, 0, -this.benchSpot.z));
    if (trip.t >= trip.time) {
      this.pos.copy(this.benchSpot);
      this.yaw = seated;
      return;
    }
    trip.t = Math.min(trip.time, trip.t + dt);
    const k = easeInOut(trip.t / trip.time);
    this.pos.lerpVectors(trip.from, this.benchSpot, k).y += Math.sin(Math.PI * k) * FOUL.benchArc;
    this.yaw = wrapAngle(trip.yaw + wrapAngle(seated - trip.yaw) * smoothstep(FOUL.benchTurn[0], FOUL.benchTurn[1], k));
  },

  /**
   * Thrown off the scooter: dazed, then walks to where the scooter landed (slid on; right beside him after a fall
   * with it, missiles.knock.slide).
   */
  fall(pitch) {
    const [near, far] = this.tumbling ? KO.slide : G.scooterSlide;
    const slide = clamp(Math.hypot(this.vel.x, this.vel.z) * G.slideShare, near, far);
    flat.set(this.vel.x, 0, this.vel.z);
    if (flat.lengthSq() < 0.01) flat.set(this.forward.x, 0, this.forward.z);
    flat.normalize();
    const floor = pitch.groundAt(this.pos);
    this.scooterPos.set(this.pos.x, floor, this.pos.z).addScaledVector(flat, slide); // the scooter slides on
    pitch.confine(this.scooterPos);
    pitch.clearFlat(this.scooterPos, G.pickupRadius); // never inside a house, so you can walk to it
    this.scooterPos.y = pitch.groundAt(this.scooterPos);
    this.scooterYaw = rand(0, Math.PI * 2);
    this.mode = 'down';
    this.modeTime = G.dazeTime;
    this.stun = this.recover = this.shoveTime = this.reachTime = this.stagger = 0;
    this.tumbling = false;
    this.shield = false;
    this.trick = null;
    this.trickRotation.set(0, 0, 0);
    this.drift.active = false;
    this.pos.y = floor + G.lieHeight;
    this.vel.set(0, 0, 0);
    this.speed = 0;
    this.pitch = 0;
    this.stats.falls++;
    this.events.emit('rider:fell', { rider: this });
  },

  /** Sent off for a foul: flies to the bench at the side of the pitch in `travel` seconds, then sits out `seconds`. */
  sendToBench(spot, seconds, travel = 0) {
    this.report('sendToBench', spot, seconds, travel);
    this.mode = 'bench';
    this.modeTime = seconds + travel;
    this.benchSpot.copy(spot);
    Object.assign(this.benchTrip, { time: travel, t: 0, yaw: yawOf(flat.subVectors(spot, this.pos).setY(0)) });
    this.benchTrip.from.copy(this.pos);
    this.vel.set(0, 0, 0);
    this.speed = 0;
    this.pitch = 0;
    this.glide = null;
    this.rideToBench(0);
    this.stun = this.recover = this.shoveTime = this.reachTime = this.stagger = 0;
    this.tumbling = false;
    this.shield = false;
    this.trick = null;
    this.trickRotation.set(0, 0, 0);
    this.drift.active = false;
    this.turbo.time = 0;
  },
};
