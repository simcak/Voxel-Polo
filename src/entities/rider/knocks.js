// Knocks from outside (collisions, missiles, fouls). On the LAN server they are also sent to the rider's owner
// (report), whose browser applies them (applyEffect).
// A part of Rider (entities/Rider.js adds these members to its prototype).

import * as THREE from 'three';
import { CONFIG } from '../../config.js';
import { rightFromYaw } from '../../core/math.js';

const F = CONFIG.flight;
const right = new THREE.Vector3();

export const knocksPart = {
  stunBy(push, seconds = F.stunTime) {
    this.report('stunBy', push, seconds);
    this.stun = seconds;
    this.trick = null;
    this.trickRotation.set(0, 0, 0);
    this.drift.active = false;
    this.shield = false;
    this.speed *= 0.3;
    this.vel.addScaledVector(push, F.knockback / this.perf.weight); // heavier parts are thrown less far
  },

  clearStun() {
    this.report('clearStun');
    this.stun = 0;
  },

  nudge(dir, amount) {
    this.report('nudge', dir, amount);
    this.pos.addScaledVector(dir, amount);
  },

  push(dir, amount) {
    this.report('push', dir, amount);
    this.vel.addScaledVector(dir, amount);
  },

  /** A hit changes the speed the scooter keeps: pushed on or held back by `delta` (m/s), then only `keep` of it is left. */
  hitSpeed(delta, keep) {
    this.report('hitSpeed', delta, keep);
    this.speed = (this.speed + delta) * keep;
  },

  /** A blow takes the speed at once: only `keep` of it is left. */
  brakeBy(keep) {
    this.report('brakeBy', keep);
    this.speed *= keep;
    this.vel.multiplyScalar(keep);
  },

  /** A collision ends a ram; it counts as a hit (no clumsy miss afterwards). */
  endShove() {
    this.report('endShove');
    if (this.shoveTime > 0) this.shoveHit = true;
    this.shoveTime = 0;
  },

  addRecover(seconds) {
    this.report('addRecover', seconds);
    this.recover = Math.max(this.recover, seconds);
  },

  /**
   * Spun out by a ram that landed: no control while the rider whirls round (anim.spin) for `seconds` ×
   * the role's spinShare. A drift or a trick is over.
   */
  spinOut(seconds) {
    this.report('spinOut', seconds);
    const s = seconds * (this.roleCfg.spinShare ?? 1);
    this.endDrift(false);
    this.trick = null;
    this.trickRotation.set(0, 0, 0);
    this.recover = Math.max(this.recover, s);
    this.anim.spin = Math.max(this.anim.spin, s);
  },

  /**
   * Half thrown off by a missile: he hangs off the side the blast (`push`) throws him to and has to climb back into
   * the saddle (climb, unstagger) before he can steer, catch or fire again. A drift or a trick is over.
   */
  staggerBy(push) {
    this.report('staggerBy', push);
    this.endDrift(false);
    this.trick = null;
    this.trickRotation.set(0, 0, 0);
    this.boosting = false;
    this.stagger = push.dot(rightFromYaw(this.yaw, right)) >= 0 ? 1 : -1;
    this.staggerAge = 0;
    this.events.emit('rider:stagger', { rider: this });
  },

  /** Thrown off by a missile: he falls to the ground with the scooter (Rider.updateFlight), then walks to it. */
  knockOff() {
    this.report('knockOff');
    this.endDrift(false);
    this.trick = null;
    this.trickRotation.set(0, 0, 0);
    this.boosting = false;
    this.shield = false;
    this.stagger = this.stun = this.recover = 0;
    this.tumbling = true;
  },

  /** Climbs `amount` (a share of the whole way) back into the saddle. */
  climb(amount) {
    const left = Math.abs(this.stagger) - amount;
    this.stagger = left > 0 ? Math.sign(this.stagger) * left : 0;
  },

  /** Hanging off the scooter he climbs back on his own, in staggerTime seconds from the hit. */
  unstagger(dt) {
    if (!this.stagger) return;
    this.staggerAge += dt;
    this.climb(dt / this.staggerTime);
  },

  /** Hit by a missile: top speed, boost and moves × `factor` for `seconds`. */
  slowBy(factor, seconds) {
    this.report('slowBy', factor, seconds);
    this.slow.factor = factor;
    this.slow.time = Math.max(this.slow.time, seconds);
  },

  /** Caught the Comet: reach done, no recovery after a dive, catch animation. */
  caught() {
    this.report('caught');
    if (this.reaching) {
      this.reachHit = true;
      this.reachTime = 0;
    }
    if (this.trick) this.trick.caught = true;
    this.anim.catch = CONFIG.animation.catch;
  },

  /** Records an outside effect for the LAN player owning this rider (no-op everywhere else). */
  report(name, ...args) {
    if (this.outbox) this.outbox.push([name, args.map((a) => (a?.isVector3 ? [a.x, a.y, a.z] : a))]);
  },

  /** Applies an effect recorded by the server to this (local) rider. */
  applyEffect([name, args]) {
    const allowed = [
      'stunBy', 'clearStun', 'nudge', 'push', 'hitSpeed', 'brakeBy', 'endShove', 'addRecover', 'spinOut', 'staggerBy', 'knockOff',
      'slowBy', 'caught', 'reachSucceeded', 'sendToBench', 'placeAt', 'glideTo',
    ];
    if (!allowed.includes(name)) return;
    this[name](...args.map((a) => (Array.isArray(a) ? new THREE.Vector3(...a) : a)));
  },
};
