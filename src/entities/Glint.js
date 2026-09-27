import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { UP, lerp, rand, randIn } from '../core/math.js';
import { Ball } from './Ball.js';

const G = CONFIG.balls.glint;
const desired = new THREE.Vector3();
const away = new THREE.Vector3();
const side = new THREE.Vector3();
const inward = new THREE.Vector3();
const steer = new THREE.Vector3();

/**
 * A fluttering little cube that wanders and darts away from trackers. Every hunt tires it out (`fatigue`), and
 * after a dash it is winded for a moment. Sealed by one tracker, it hides and comes back for the next one;
 * when no tracker is left it is gone for good.
 * `active` = in play; `visible` = can be seen and caught right now (it vanishes from time to time);
 * `heldBy` = a tracker has it in hand but still has to type the code to seal the catch.
 */
export class Glint extends Ball {
  constructor() {
    super(G.radius);
    this.wanderTarget = new THREE.Vector3();
    this.reset();
  }

  reset() {
    this.active = false;
    this.visible = false;
    this.sealed = 0;            // how many times it has been sealed this match
    this.stamina = 1;
    this.winded = false;
    this.huntTime = 0;          // seconds seen in this hunt
    this.fatigue = 0;           // 0..1 over the hunt
    this.age = 0;
    this.wanderTimer = 0;
    this.dodgeSign = 1;
    this.showTimer = 0;
    this.jukeTimer = 0;
    this.heldBy = null;
  }

  spawn(pitch) {
    this.active = true;
    this.visible = true;
    this.showTimer = randIn(G.visibleFor);
    pitch.randomPoint(0.5, 12, 30, this.pos);
    this.vel.set(0, 0, 0);
  }

  update(dt, ctx, time) {
    if (!this.active) return;
    if (!this.heldBy && !ctx.riders.some((r) => r.role === 'tracker')) {
      this.active = this.visible = false; // nobody left to hunt it
      return;
    }
    this.age += dt;
    const { pitch } = ctx;
    if (this.heldBy) {
      this.heldBy.handPosition(this.pos);
      this.vel.copy(this.heldBy.vel);
      return;
    }

    this.showTimer -= dt;
    if (this.showTimer <= 0) {
      if (this.visible) ctx.events.emit('glint:vanish', { pos: this.pos.clone() });
      this.visible = !this.visible;
      this.showTimer = randIn(this.visible ? G.visibleFor : G.hiddenFor);
      if (this.visible) {
        pitch.randomPoint(0.7, 10, 34, this.pos);
        this.vel.set(0, 0, 0);
        ctx.events.emit('glint:appear', { pos: this.pos.clone() });
      }
    }
    if (!this.visible) return;
    this.huntTime += dt;
    this.fatigue = Math.min(1, this.huntTime / G.tireTime);

    this.wanderTimer -= dt;
    if (this.wanderTimer <= 0 || this.pos.distanceTo(this.wanderTarget) < 4) {
      pitch.randomPoint(0.85, G.minAltitude, G.maxAltitude, this.wanderTarget);
      this.wanderTimer = randIn(G.wanderEvery);
    }

    let hunter = null;
    let nearest = Infinity;
    for (const r of ctx.riders) {
      if (r.role !== 'tracker' || !r.ready) continue;
      const d = r.pos.distanceTo(this.pos);
      if (d < nearest) {
        nearest = d;
        hunter = r;
      }
    }

    const pace = lerp(1, G.tiredFactor, this.fatigue);
    this.jukeTimer -= dt;
    if (hunter && nearest < G.jukeRadius && this.jukeTimer <= 0 && !this.winded) {
      // Reflex dart: a sharp sideways jump when a hand reaches for it.
      away.subVectors(this.pos, hunter.pos).normalize();
      side.crossVectors(away, UP).normalize().multiplyScalar(Math.random() < 0.5 ? -1 : 1);
      this.vel.copy(side).addScaledVector(away, 0.7).setY(rand(-0.4, 0.6)).normalize().multiplyScalar(G.burstSpeed * pace);
      this.jukeTimer = G.jukeCooldown;
    }
    let speed;
    const chased = hunter && nearest < G.fleeRadius;
    if (this.winded) {
      // Out of breath: it only flutters slowly away until it has its stamina back. The moment to catch it.
      if (chased) desired.subVectors(this.pos, hunter.pos);
      else desired.subVectors(this.wanderTarget, this.pos);
      speed = G.windedSpeed * pace;
      this.stamina = Math.min(1, this.stamina + G.staminaRegen * dt);
      if (this.stamina >= G.recoverAt) this.winded = false;
    } else if (chased) {
      // Dart sideways rather than straight away: that is what makes it hard to catch.
      away.subVectors(this.pos, hunter.pos).normalize();
      side.crossVectors(away, UP).normalize().multiplyScalar(this.dodgeSign);
      desired.copy(away).addScaledVector(side, 0.9);
      if (Math.random() < dt * 0.8) this.dodgeSign *= -1;
      speed = G.burstSpeed * pace;
      this.stamina -= dt / G.burstTime;
      if (this.stamina <= 0) {
        this.stamina = 0;
        this.winded = true;
      }
    } else {
      desired.subVectors(this.wanderTarget, this.pos);
      speed = G.cruiseSpeed * pace;
      this.stamina = Math.min(1, this.stamina + G.staminaRegen * dt);
    }
    desired.normalize();

    const edge = pitch.boundsRatio(this.pos);
    if (edge > 0.8) desired.addScaledVector(pitch.inwardNormal(this.pos, inward), (edge - 0.8) * 6);
    if (this.pos.y < G.minAltitude * pitch.heightScale) desired.y += 0.8;
    if (this.pos.y > G.maxAltitude * pitch.heightScale) desired.y -= 0.8;
    const j = G.jitter / 10;
    desired.x += Math.sin(time * 7.3) * j;
    desired.y += Math.sin(time * 5.1 + 1) * j * 0.6;
    desired.z += Math.cos(time * 6.7) * j;
    desired.normalize().multiplyScalar(speed);

    steer.subVectors(desired, this.vel).clampLength(0, G.accel * dt);
    this.vel.add(steer);
    this.pos.addScaledVector(this.vel, dt);
    this.bounce(pitch, 0.6);
  }

  /** A tracker within `radius` gets hold of it (the catch still has to be sealed). */
  tryGrab(rider, radius = G.grabRadius) {
    if (!this.active || !this.visible || this.heldBy) return false;
    if (rider.pos.distanceTo(this.pos) > radius) return false;
    this.heldBy = rider;
    return true;
  }

  /** The code was typed correctly: it hides, rested, and comes back later for the next tracker. */
  seal() {
    this.heldBy = null;
    this.sealed++;
    this.visible = false;
    this.showTimer = G.respawnAfter;
    this.huntTime = this.fatigue = 0;
    this.stamina = 1;
    this.winded = false;
  }

  /** A typo, a timeout or a hit: it wriggles free, vanishes and reappears elsewhere. */
  escape() {
    this.heldBy = null;
    this.vel.set(rand(-1, 1), rand(0.3, 1), rand(-1, 1)).normalize().multiplyScalar(CONFIG.glintFinale.escapeSpeed);
    this.pos.addScaledVector(this.vel, 0.05);
    this.visible = false;
    this.showTimer = CONFIG.glintFinale.hideAfterEscape;
    this.jukeTimer = 0;
  }
}
