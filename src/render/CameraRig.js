import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { DEG, UP, clamp, damp, dampFactor, dirFromYawPitch, lerp, pitchOf, rand, wrapAngle, yawOf } from '../core/math.js';

const C = CONFIG.camera;
const G = CONFIG.graphics;
const tmpDir = new THREE.Vector3();
const tmpGoal = new THREE.Vector3();
const tmpUp = new THREE.Vector3();
const tmpAim = new THREE.Vector3();
const turn = new THREE.Quaternion();
const fullTurn = new THREE.Quaternion();

/**
 * How far the camera tilts with the rider: `pitchFollow` of it in level flight, all of it upside down, so a loop
 * takes the camera all the way round (smooth and turning the same way throughout).
 */
const followPitch = (pitch) => pitch - (1 - C.pitchFollow) * Math.sin(pitch);

/**
 * Chase camera behind the player (with free look and a short follow of fired missiles), turning upside down
 * with them through a loop, a lower camera on foot, and a slow orbit around the arena in menus.
 */
export class CameraRig {
  constructor(camera) {
    this.camera = camera;
    this.position = new THREE.Vector3(0, 40, -140);
    this.look = new THREE.Vector3(0, 15, 0);
    this.up = UP.clone();     // the camera's up: the rider's up in flight, so the horizon turns over in a loop
    this.shake = 0;
    this.baseFov = camera.fov; // the field of view the rig eases towards…
    this.punch = 0;           // …plus a quick kick (degrees) when you hit or are hit
    this.orbitAngle = 0;
    this.setOrbit(CONFIG.arenas[CONFIG.world.defaultArena].orbit, 1);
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

  /** Kicks the field of view by `degrees` (negative zooms in); it settles at camera.punchDecay. */
  addPunch(degrees) {
    this.punch += degrees;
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
    const pitch = followPitch(rider.pitch);
    dirFromYawPitch(rider.yaw, pitch, tmpDir);
    dirFromYawPitch(rider.yaw, pitch + Math.PI / 2, this.up);
    this.position.copy(rider.pos).addScaledVector(tmpDir, -C.distance).addScaledVector(this.up, C.height);
    this.look.copy(rider.pos).addScaledVector(tmpDir, C.lookAhead).addScaledVector(this.up, C.lookHeight);
  }

  /** The menu fly-around of an arena (`orbit` from CONFIG.arenas), for a pitch of `scale`. */
  setOrbit(orbit, scale) {
    this.orbitPath = orbit;
    this.orbitScale = scale;
  }

  /**
   * `wide` (0..1) pulls the camera back and widens the view (a warden over the water of his crease).
   * `pitch` keeps the camera near the flight area, out of the scenery. The rider always stays in view.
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
      this.lookPitch = damp(this.lookPitch, clamp(wrapAngle(pitchOf(tmpDir) - followPitch(rider.pitch)), -1, 1), C.trackSharpness, dt);
    } else if (!this.freeLooking) {
      this.lookYaw = damp(this.lookYaw, 0, C.freeLookReturn, dt);
      this.lookPitch = damp(this.lookPitch, 0, C.freeLookReturn, dt);
    }

    const yaw = rider.yaw + this.lookYaw;
    const flying = rider.mode === 'fly';
    const basePitch = onFoot ? rider.pitch * 0.6 : rider.pitch;
    const camPitch = (flying ? followPitch(basePitch) : basePitch * C.pitchFollow) + this.lookPitch;
    if (flying) dirFromYawPitch(yaw, camPitch + Math.PI / 2, tmpUp);
    else tmpUp.copy(UP);
    this.up.lerp(tmpUp, dampFactor(C.lookSharpness, dt));
    if (this.up.lengthSq() < 1e-4) this.up.copy(tmpUp);
    this.up.normalize();

    dirFromYawPitch(yaw, camPitch, tmpDir);
    tmpGoal.copy(rider.pos).addScaledVector(tmpDir, -distance).addScaledVector(tmpUp, height);
    if (pitch) this.keepClear(pitch, tmpGoal);
    this.position.lerp(tmpGoal, dampFactor(C.followSharpness, dt));

    dirFromYawPitch(yaw, basePitch + this.lookPitch, tmpDir);
    tmpGoal.copy(rider.pos).addScaledVector(tmpDir, C.lookAhead).addScaledVector(tmpUp, onFoot ? 0.6 : C.lookHeight);
    this.look.lerp(tmpGoal, dampFactor(C.lookSharpness, dt));

    const fov = G.fov + G.fovBoost * speed01 + C.warden.fov * this.wide;
    this.keepInView(rider.pos, Math.min(fov, this.camera.fov));
    this.apply(dt, fov);
  }

  /**
   * Keeps the camera close to the flight area (the arena's scenery stands further out) and above the ground.
   * It may look through targets from behind them: a warden over his crease sees the same all the way to them.
   * In free flight it follows you anywhere, only out of the ground, the walls and the roofs.
   */
  keepClear(pitch, goal) {
    if (pitch.open) pitch.pushOffSolids(goal, null, pitch.region.clearRadius, 0);
    else pitch.clampInside(goal, 1 + C.edgeMargin / pitch.bounds.b);
    goal.y = Math.max(goal.y, pitch.groundAt(goal) + C.groundClear);
  }

  /**
   * Turns the aim towards `target` when it would drift out of the view (a camera held close above the rider
   * by the ground or the edge of the flight area): it stays within `camera.keepInView` of the half view.
   */
  keepInView(target, fov) {
    tmpAim.subVectors(this.look, this.position);
    const reach = tmpAim.length();
    tmpDir.subVectors(target, this.position);
    if (reach < 1e-3 || tmpDir.lengthSq() < 1e-6) return;
    tmpAim.divideScalar(reach);
    tmpDir.normalize();
    const half = Math.atan(Math.tan((fov * DEG) / 2) * Math.min(1, this.camera.aspect)); // the narrower half angle
    const off = tmpAim.angleTo(tmpDir);
    const max = C.keepInView * half;
    if (off <= max) return;
    fullTurn.setFromUnitVectors(tmpAim, tmpDir);
    turn.identity().slerp(fullTurn, (off - max) / off);
    this.look.copy(this.position).addScaledVector(tmpAim.applyQuaternion(turn), reach);
  }

  /** A penalty shot seen from behind the shooter, looking at the targets (for everyone standing still). */
  watch(shooter, goal, dt) {
    const W = C.watch;
    tmpDir.subVectors(shooter.pos, goal).setY(0).normalize();
    tmpGoal.copy(shooter.pos).addScaledVector(tmpDir, W.distance);
    tmpGoal.y += W.height;
    this.position.lerp(tmpGoal, dampFactor(C.followSharpness, dt));
    this.look.lerp(goal, dampFactor(C.lookSharpness, dt));
    this.level(dt);
    this.apply(dt, G.fov);
  }

  orbit(dt) {
    const O = this.orbitPath;
    const r = O.radius * this.orbitScale;
    this.orbitAngle += C.orbitSpeed * dt;
    tmpGoal.set(Math.cos(this.orbitAngle) * r, O.height * this.orbitScale, Math.sin(this.orbitAngle) * r * O.squash);
    this.position.lerp(tmpGoal, dampFactor(C.orbitSharpness, dt));
    this.look.lerp(tmpGoal.set(0, O.look, 0), dampFactor(C.orbitSharpness, dt));
    this.level(dt);
    this.apply(dt, G.fov);
  }

  /** Turns the camera's up back to the sky (it may still be upside down after a loop). */
  level(dt) {
    this.up.lerp(UP, dampFactor(C.lookSharpness, dt));
    if (this.up.lengthSq() < 1e-4) this.up.copy(UP);
    this.up.normalize();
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
    cam.up.copy(this.up);
    cam.lookAt(this.look);
    this.baseFov = damp(this.baseFov, fov, 4, dt);
    this.punch = damp(this.punch, 0, C.punchDecay, dt);
    const nextFov = this.baseFov + this.punch;
    if (Math.abs(nextFov - cam.fov) > 0.01) {
      cam.fov = nextFov;
      cam.updateProjectionMatrix();
    }
  }
}
