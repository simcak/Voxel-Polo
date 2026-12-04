import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { Ball } from './Ball.js';

const MS = CONFIG.missiles;
const aim = new THREE.Vector3();
const axis = new THREE.Vector3();

/**
 * A missile fired by a gunner: it flies on its own for `missiles.life` seconds, chasing the rival it was fired at
 * (see `home`), and explodes on a rival, on anything solid, on the ground or at the edge of the flight area.
 * Pure game logic, like every ball.
 */
export class Missile extends Ball {
  /**
   * `homing`: { radius (turning circle, m), grip (keeps its lock through a barrel roll) }, see actions.missileHoming.
   * `power`: 0..1, how fast its word was typed (a strong one throws the Comet carrier off, missiles.knock).
   */
  constructor({ id, from, dir, speed, shooter, target, homing, power = 0 }) {
    super(MS.radius);
    this.id = id;
    this.pos.copy(from);
    this.vel.copy(dir).multiplyScalar(speed);
    this.shooter = shooter;
    this.team = shooter.team;
    this.target = target;
    this.radiusTurn = homing.radius;
    this.grip = homing.grip;
    this.life = MS.life;
    this.alive = true;
    this.power = power;
    this.dodged = false;          // flew through a rival's barrel roll (told once, see Contacts)
  }

  /**
   * Bends the flight towards where the target will be when it gets there, without losing speed. A barrel roll (or
   * anything else that makes the target untouchable) breaks the lock, unless it grips.
   */
  home(dt) {
    const t = this.target;
    if (!t) return;
    if (!t.ready || (t.invuln > 0 && !(this.grip && t.dodging))) {
      this.target = null;
      return;
    }
    const speed = this.vel.length();
    if (speed < 1) return;
    aim.copy(t.pos).addScaledVector(t.vel, Math.min(MS.homing.maxLead, this.pos.distanceTo(t.pos) / speed)).sub(this.pos);
    if (aim.lengthSq() < 0.01) return;
    const angle = this.vel.angleTo(aim);
    const maxTurn = (speed / this.radiusTurn) * dt;
    if (angle <= maxTurn) {
      this.vel.copy(aim).setLength(speed);
      return;
    }
    axis.crossVectors(this.vel, aim);
    if (axis.lengthSq() < 1e-8) return;
    this.vel.applyAxisAngle(axis.normalize(), maxTurn).setLength(speed);
  }

  /** Flies on. Returns true when it blows up on its own (spent, solid, ground or the edge of the flight area). */
  update(dt, pitch) {
    if (!this.alive) return false;
    this.life -= dt;
    this.home(dt);
    this.pos.addScaledVector(this.vel, dt);
    const out = this.life <= 0 || pitch.boundsRatio(this.pos) > 1 || this.pos.y > pitch.bounds.top || this.pos.y < pitch.groundAt(this.pos) + this.radius;
    if (out || pitch.pushOffSolids(this.pos, this.vel, this.radius, 0) > 0) this.alive = false;
    return !this.alive;
  }
}
