import * as THREE from 'three';
import { CONFIG } from '../config.js';

const inward = new THREE.Vector3();

/**
 * Shared base for the Comet and the missiles: position, velocity and bouncing.
 * Pure game logic (no meshes), so the same code runs in the browser and on the LAN server.
 */
export class Ball {
  constructor(radius) {
    this.radius = radius;
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.visible = true;
  }

  /**
   * Bounces off the ground, the ceiling, the edge of the pitch (balls never leave it), the goal frames and the benches.
   * `roll`: share of the speed along the ground kept at every bounce on it.
   */
  bounce(pitch, restitution, roll = 1) {
    pitch.pushOffSolids(this.pos, this.vel, this.radius, CONFIG.pitch.rimBounce);
    const floor = pitch.groundAt(this.pos) + this.radius;
    if (this.pos.y < floor) {
      this.pos.y = floor;
      if (this.vel.y < 0) {
        this.vel.y = -this.vel.y * restitution;
        this.vel.x *= roll;
        this.vel.z *= roll;
      }
    }
    if (this.pos.y > pitch.bounds.top) {
      this.pos.y = pitch.bounds.top;
      this.vel.y = -Math.abs(this.vel.y) * restitution;
    }
    if (pitch.boundsRatio(this.pos) > 1) {
      pitch.inwardNormal(this.pos, inward);
      const vn = this.vel.dot(inward);
      if (vn < 0) this.vel.addScaledVector(inward, -vn * (1 + restitution));
      pitch.clampInside(this.pos, 1);
    }
  }
}
