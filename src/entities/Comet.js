import { CONFIG } from '../config.js';
import { createComet } from '../render/models.js';
import { Ball } from './Ball.js';

const C = CONFIG.balls.comet;

/** The scoring ball. Either held by a rider or flying free under light gravity. */
export class Comet extends Ball {
  constructor() {
    super(createComet(), C.radius, 0.7);
    this.holder = null;
    this.lastThrower = null;
    this.throwTime = -Infinity;
    this.blockedRider = null;   // the thrower cannot catch it back instantly
    this.blockTimer = 0;
    this.dead = false;          // true between a goal and the restart
  }

  reset(pos) {
    this.release();
    this.pos.copy(pos);
    this.vel.set(0, 0, 0);
    this.lastThrower = null;
    this.blockedRider = null;
    this.blockTimer = 0;
    this.dead = false;
  }

  attach(rider) {
    this.release();
    this.holder = rider;
    rider.hasComet = true;
    this.dead = false;
  }

  release() {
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
      rider.cooldowns.catch <= 0 &&
      !(rider === this.blockedRider && this.blockTimer > 0)
    );
  }

  update(dt, pitch) {
    this.blockTimer = Math.max(0, this.blockTimer - dt);
    if (this.holder) {
      this.holder.handPosition(this.pos);
      this.vel.copy(this.holder.vel);
    } else {
      this.vel.y -= C.gravity * dt;
      this.vel.multiplyScalar(Math.max(0, 1 - C.drag * dt));
      this.pos.addScaledVector(this.vel, dt);
      this.bounce(pitch, C.bounce);
    }
    this.mesh.rotation.x += this.vel.length() * dt * 0.6;
    this.mesh.rotation.y += dt;
  }
}
