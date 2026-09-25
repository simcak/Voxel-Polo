import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { DEG, clamp, damp, dampFactor, dirFromYawPitch, lerp, pitchOf, rand, wrapAngle, yawOf } from '../core/math.js';

const C = CONFIG.camera;
const G = CONFIG.graphics;
const tmpDir = new THREE.Vector3();
const tmpGoal = new THREE.Vector3();

/**
 * Chase camera behind the player (with free look and a short follow of batted Stingers),
 * a lower camera on foot, and a slow orbit around the pitch in menus.
 */
export class CameraRig {
  constructor(camera) {
    this.camera = camera;
    this.position = new THREE.Vector3(0, 40, -140);
    this.look = new THREE.Vector3(0, 15, 0);
    this.shake = 0;
    this.orbitAngle = 0;
    this.orbitScale = 1;
    this.lookYaw = 0;         // free-look offsets from the rider's heading
    this.lookPitch = 0;
    this.freeLooking = false;
    this.trackTarget = null;
    this.trackTime = 0;
    this.wide = 0;            // 0..1 blend towards the wide warden view
  }

  addShake(amount) {
    this.shake = Math.min(1.5, this.shake + amount);
  }

  addLook(dYaw, dPitch) {
    this.setLook(this.lookYaw + dYaw, this.lookPitch + dPitch);
  }

  setLook(yaw, pitch) {
    this.trackTime = 0;
    this.lookYaw = wrapAngle(yaw);
    this.lookPitch = clamp(pitch, -C.freeLookMaxPitch * DEG, C.freeLookMaxPitch * DEG);
  }

  /** Turn the view towards `object` (anything with `pos`) for a moment. */
  track(object, seconds) {
    this.trackTarget = object;
    this.trackTime = seconds;
  }

  resetLook() {
    this.lookYaw = this.lookPitch = 0;
    this.trackTime = 0;
    this.freeLooking = false;
  }

  /** Snap behind the rider (used at kickoff so the camera does not fly across the pitch). */
  snapTo(rider) {
    this.resetLook();
    dirFromYawPitch(rider.yaw, rider.pitch * C.pitchFollow, tmpDir);
    this.position.copy(rider.pos).addScaledVector(tmpDir, -C.distance).y += C.height;
    this.look.copy(rider.pos).addScaledVector(tmpDir, C.lookAhead).y += C.lookHeight;
  }

  /**
   * `wide` (0..1) pulls the camera back and widens the view (a warden in front of his hoops).
   * `pitch` keeps the camera out of the stands and inside a tunnel you fly through.
   */
  follow(rider, dt, speed01, wide = 0, pitch = null) {
    const onFoot = rider.mode !== 'fly' && rider.mode !== 'bench';
    this.wide = damp(this.wide, wide, C.warden.blend, dt);
    const distance = onFoot ? C.walkDistance : lerp(C.distance, C.warden.distance, this.wide);
    const height = onFoot ? C.walkHeight : lerp(C.height, C.warden.height, this.wide);
    if (this.trackTime > 0 && this.trackTarget && !this.freeLooking) {
      this.trackTime -= dt;
      tmpDir.subVectors(this.trackTarget.pos, rider.pos);
      this.lookYaw = damp(this.lookYaw, wrapAngle(yawOf(tmpDir) - rider.yaw), C.trackSharpness, dt);
      this.lookPitch = damp(this.lookPitch, clamp(pitchOf(tmpDir) - rider.pitch * C.pitchFollow, -1, 1), C.trackSharpness, dt);
    } else if (!this.freeLooking) {
      this.lookYaw = damp(this.lookYaw, 0, C.freeLookReturn, dt);
      this.lookPitch = damp(this.lookPitch, 0, C.freeLookReturn, dt);
    }

    const yaw = rider.yaw + this.lookYaw;
    const basePitch = onFoot ? rider.pitch * 0.6 : rider.pitch;
    dirFromYawPitch(yaw, basePitch * C.pitchFollow + this.lookPitch, tmpDir);
    tmpGoal.copy(rider.pos).addScaledVector(tmpDir, -distance);
    tmpGoal.y += height;
    if (pitch) this.keepClear(pitch, rider, tmpGoal);
    this.position.lerp(tmpGoal, dampFactor(C.followSharpness, dt));
    if (pitch && rider.pos.y < -0.5) this.keepClear(pitch, rider, this.position); // no lag through tunnel walls

    dirFromYawPitch(yaw, basePitch + this.lookPitch, tmpDir);
    tmpGoal.copy(rider.pos).addScaledVector(tmpDir, C.lookAhead);
    tmpGoal.y += onFoot ? 0.6 : C.lookHeight;
    this.look.lerp(tmpGoal, dampFactor(C.lookSharpness, dt));

    this.apply(dt, G.fov + G.fovBoost * speed01 + C.warden.fov * this.wide);
  }

  /**
   * Keeps the camera out of the stands, in front of the hoops (a warden's pulled-back view must not
   * look through his own hoop) and, when the rider is underground, inside the tunnel.
   */
  keepClear(pitch, rider, goal) {
    if (rider.pos.y < -0.5) {
      goal.y = Math.min(goal.y, rider.pos.y + 1.4);
      pitch.confineUnderground(goal, null, 0.5);
    } else {
      pitch.pushOutOfTowers(goal, null, 0.6);
      for (const team of pitch.teams) {
        const side = pitch.defendSide(team);
        if (pitch.frontDistance(rider.pos, team) > 2 && pitch.frontDistance(goal, team) < 1.5) goal.x = side * (pitch.hoopX - 1.5);
      }
    }
    goal.y = Math.max(goal.y, pitch.groundAt(goal) + 0.8);
  }

  orbit(dt) {
    const r = C.orbitRadius * this.orbitScale;
    this.orbitAngle += C.orbitSpeed * dt;
    tmpGoal.set(Math.cos(this.orbitAngle) * r, C.orbitHeight, Math.sin(this.orbitAngle) * r * 0.7);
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
