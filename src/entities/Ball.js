import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { createShadow, placeShadow } from '../render/models.js';

const TOP = CONFIG.pitch.bounds.top;
const inward = new THREE.Vector3();

/** Shared base for the Comet, Stingers and the Glint: position, velocity, bouncing, mesh sync. */
export class Ball {
  constructor(mesh, radius, shadowSize) {
    this.mesh = mesh;
    this.radius = radius;
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.shadow = createShadow(shadowSize);
    this.visible = true;
  }

  /** Bounces off the ground, the ceiling and the flight boundary. */
  bounce(pitch, restitution) {
    if (this.pos.y < this.radius) {
      this.pos.y = this.radius;
      if (this.vel.y < 0) {
        this.vel.y = -this.vel.y * restitution;
        this.vel.x *= 0.85;
        this.vel.z *= 0.85;
      }
    }
    if (this.pos.y > TOP) {
      this.pos.y = TOP;
      this.vel.y = -Math.abs(this.vel.y) * restitution;
    }
    if (pitch.boundsRatio(this.pos) > 1) {
      pitch.inwardNormal(this.pos, inward);
      const vn = this.vel.dot(inward);
      if (vn < 0) this.vel.addScaledVector(inward, -vn * (1 + restitution));
      pitch.clampInside(this.pos, 1);
    }
  }

  sync() {
    this.mesh.visible = this.visible;
    this.shadow.visible = this.visible;
    this.mesh.position.copy(this.pos);
    placeShadow(this.shadow, this.pos);
  }
}
