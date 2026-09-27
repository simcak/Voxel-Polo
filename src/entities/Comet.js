import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { Ball } from './Ball.js';

const C = CONFIG.balls.comet;
const POSSESSION = CONFIG.rules.possession;
const toward = new THREE.Vector3();
const PASS_TIME = 3; // seconds a pass keeps bending towards its receiver

/** The scoring ball. Either held by a rider or flying free under light gravity. */
export class Comet extends Ball {
  constructor() {
    super(C.radius);
    this.holder = null;
    this.lastThrower = null;
    this.throwTime = -Infinity;
    this.blockedRider = null;   // the thrower cannot catch it back instantly
    this.blockTimer = 0;
    this.dead = false;          // true between a goal and the restart
    this.shotValid = false;     // thrown from outside the rival crease: may score
    this.passTarget = null;     // teammate a pass is meant for
    this.passTimer = 0;
    this.heldFor = 0;           // seconds in the current holder's hands
  }

  /** Just caught: tucked in tight, bumps and rams cannot knock it loose yet. */
  get secure() {
    return !!this.holder && this.heldFor < POSSESSION.secure;
  }

  reset(pos) {
    this.release();
    this.aimAt(null);
    this.pos.copy(pos);
    this.vel.set(0, 0, 0);
    this.lastThrower = null;
    this.blockedRider = null;
    this.blockTimer = 0;
    this.dead = false;
    this.shotValid = false;
  }

  /** A pass bends gently towards `receiver` once it gets close (makes receiving feel fair). */
  aimAt(receiver) {
    this.passTarget = receiver;
    this.passTimer = receiver ? PASS_TIME : 0;
  }

  attach(rider) {
    this.release();
    this.aimAt(null);
    this.holder = rider;
    this.heldFor = 0;
    rider.hasComet = true;
    this.dead = false;
    this.shotValid = false;
  }

  release() {
    this.aimAt(null);
    if (!this.holder) return;
    this.holder.hasComet = false;
    this.holder = null;
  }

  canBeCaughtBy(rider) {
    return (
      !this.dead &&
      !this.holder &&
      rider.canCatch &&
      rider.ready &&
      !rider.frozen &&
      rider.cooldowns.catch <= 0 &&
      !(rider === this.blockedRider && this.blockTimer > 0)
    );
  }

  update(dt, pitch) {
    this.blockTimer = Math.max(0, this.blockTimer - dt);
    if (this.holder) {
      this.heldFor += dt;
      this.holder.handPosition(this.pos);
      this.vel.copy(this.holder.vel);
    } else {
      this.vel.y -= C.gravity * dt;
      this.vel.multiplyScalar(Math.max(0, 1 - (this.passTarget ? C.passDrag : C.drag) * dt));
      this.home(dt);
      this.pos.addScaledVector(this.vel, dt);
      this.bounce(pitch, C.bounce);
    }
  }

  home(dt) {
    const t = this.passTarget;
    if (!t) return;
    this.passTimer -= dt;
    if (this.passTimer <= 0 || !t.ready || this.dead) {
      this.aimAt(null);
      return;
    }
    const d = this.pos.distanceTo(t.pos);
    const speed = this.vel.length();
    if (d > C.homingRange || d < 0.01 || speed < 1 || C.passHoming <= 0) return;
    // Aim where the receiver will be when the ball gets there, not where they are now.
    toward.copy(t.pos).addScaledVector(t.vel, d / speed).sub(this.pos).setLength(speed);
    toward.sub(this.vel).clampLength(0, C.passHoming * dt);
    this.vel.add(toward).setLength(speed); // bends the path, keeps the pace
  }
}
