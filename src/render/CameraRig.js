import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { dampFactor, damp, dirFromYawPitch, rand } from '../core/math.js';

const C = CONFIG.camera;
const G = CONFIG.graphics;
const tmpDir = new THREE.Vector3();
const tmpGoal = new THREE.Vector3();

/** Smooth chase camera behind the player, or a slow orbit around the pitch in menus. */
export class CameraRig {
  constructor(camera) {
    this.camera = camera;
    this.position = new THREE.Vector3(0, 40, -140);
    this.look = new THREE.Vector3(0, 15, 0);
    this.shake = 0;
    this.orbitAngle = 0;
  }

  addShake(amount) {
    this.shake = Math.min(1.5, this.shake + amount);
  }

  /** Snap behind the rider (used at kickoff so the camera does not fly across the pitch). */
  snapTo(rider) {
    dirFromYawPitch(rider.yaw, rider.pitch * C.pitchFollow, tmpDir);
    this.position.copy(rider.pos).addScaledVector(tmpDir, -C.distance).y += C.height;
    this.look.copy(rider.pos).addScaledVector(tmpDir, C.lookAhead).y += C.lookHeight;
  }

  follow(rider, dt, speed01) {
    dirFromYawPitch(rider.yaw, rider.pitch * C.pitchFollow, tmpDir);
    tmpGoal.copy(rider.pos).addScaledVector(tmpDir, -C.distance);
    tmpGoal.y = Math.max(tmpGoal.y + C.height, 0.8);
    this.position.lerp(tmpGoal, dampFactor(C.followSharpness, dt));

    dirFromYawPitch(rider.yaw, rider.pitch, tmpDir);
    tmpGoal.copy(rider.pos).addScaledVector(tmpDir, C.lookAhead);
    tmpGoal.y += C.lookHeight;
    this.look.lerp(tmpGoal, dampFactor(C.lookSharpness, dt));

    this.apply(dt, G.fov + G.fovBoost * speed01);
  }

  orbit(dt) {
    this.orbitAngle += C.orbitSpeed * dt;
    tmpGoal.set(Math.cos(this.orbitAngle) * C.orbitRadius, C.orbitHeight, Math.sin(this.orbitAngle) * C.orbitRadius * 0.7);
    this.position.lerp(tmpGoal, dampFactor(2, dt));
    this.look.lerp(tmpGoal.set(0, 14, 0), dampFactor(2, dt));
    this.apply(dt, G.fov);
  }

  apply(dt, fov) {
    const cam = this.camera;
    cam.position.copy(this.position);
    if (this.shake > 0.001) {
      const s = this.shake * 0.35;
      cam.position.x += rand(-s, s);
      cam.position.y += rand(-s, s);
      this.shake = damp(this.shake, 0, C.shakeDecay, dt);
    }
    cam.lookAt(this.look);
    const nextFov = damp(cam.fov, fov, 4, dt);
    if (Math.abs(nextFov - cam.fov) > 0.01) {
      cam.fov = nextFov;
      cam.updateProjectionMatrix();
    }
  }
}
