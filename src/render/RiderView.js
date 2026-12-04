import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { DEG, clamp, damp, dampFactor, lerp, pitchOf, wrapAngle, yawOf } from '../core/math.js';
import { createRiderModel } from './riderModel.js';
import { kitOf, skinOf, teamKit } from '../rules/kits.js';
import { createScooter } from './scooterModel.js';
import { ACTION_POSES, BASE_POSES, JOINTS, blendPose, copyPose } from './riderPoses.js';
import { createShadow, placeShadow } from './models.js';
import { pixelTexture, unlit } from './materials.js';

const F = CONFIG.flight;
const A = CONFIG.animation;
const G = CONFIG.graphics;
const P = CONFIG.palette;
const SC = CONFIG.scooter;
const J = SC.jets;
const bubbleGeometry = new THREE.IcosahedronGeometry(2.1, 1);
const bubbleMaterial = new THREE.MeshLambertMaterial({
  color: P.bubble, transparent: true, opacity: G.bubbleOpacity, flatShading: true, depthWrite: false,
});
const ringGeometry = new THREE.RingGeometry(1.05, 1.45, 20).rotateX(-Math.PI / 2);
const beamGeometry = new THREE.CylinderGeometry(0.12, 0.12, 7, 6, 1, true).translate(0, 3.5, 0);
const look = new THREE.Vector3();
const glowMaterials = new Map(); // one per colour and opacity, shared by every rider
const glow = (color, opacity) => {
  const key = `${color}|${opacity}`;
  if (!glowMaterials.has(key)) glowMaterials.set(key, unlit(color, { transparent: true, opacity, depthWrite: false }));
  return glowMaterials.get(key);
};
let markerMaterial = null;

function playerMarker() {
  const markerTexture = markerMaterial?.map ?? pixelTexture(7, 6, (ctx) => {
    ctx.fillStyle = P.ink;
    ctx.fillRect(0, 0, 7, 2);
    ctx.fillRect(1, 2, 5, 2);
    ctx.fillRect(2, 4, 3, 1);
    ctx.fillRect(3, 5, 1, 1);
    ctx.fillStyle = P.marker;
    ctx.fillRect(1, 0, 5, 1);
    ctx.fillRect(2, 1, 3, 2);
    ctx.fillRect(3, 3, 1, 1);
  });
  markerMaterial ??= new THREE.SpriteMaterial({ map: markerTexture, sizeAttenuation: false, depthTest: false, transparent: true });
  const sprite = new THREE.Sprite(markerMaterial);
  sprite.scale.set(G.playerMarker, G.playerMarker * 0.86, 1);
  sprite.renderOrder = 5;
  return sprite;
}

/**
 * Everything you see of a rider: the articulated model on its jet scooter (flames, missiles on the rails), its poses
 * and one-shot actions, the scooter lying on the ground after a fall, the typing bubble and the marker above the player.
 */
export class RiderView {
  constructor(rider) {
    const skin = skinOf(rider.skinId); // a skin of CONFIG.scooter.skins paints the scooter (cosmetic only)
    this.model = createRiderModel({ team: rider.team, role: rider.role, number: rider.number, variant: rider.id, scooterSkin: skin, loadout: rider.loadout });
    this.shadow = createShadow(1.2);
    this.groundScooter = createScooter(skin ?? kitOf(rider.team, rider.role), rider.team, false, rider.loadout).group;
    this.groundScooter.scale.setScalar(G.riderScale);
    this.groundScooter.visible = false;
    this.bubble = new THREE.Mesh(bubbleGeometry, bubbleMaterial);
    this.bubble.visible = false;
    this.marker = rider.isPlayer && G.playerMarker > 0 ? playerMarker() : null;
    // A glowing ring (and for the player a light beam) marks a scooter lying on the grass.
    const light = teamKit(rider.team).light;
    this.scooterRing = new THREE.Mesh(ringGeometry, glow(light, 0.8));
    if (rider.isPlayer) this.scooterRing.add(new THREE.Mesh(beamGeometry, glow(light, 0.35)));
    this.scooterRing.visible = false;
    this.objects = [this.model.root, this.shadow, this.groundScooter, this.scooterRing, this.bubble, ...(this.marker ? [this.marker] : [])];
    // Every voxel mesh with a coarser twin (voxels.js): drawn of bigger cubes while the rider is far from the camera.
    this.twins = [];
    for (const o of this.objects) o.traverse((m) => m.geometry?.userData.far && this.twins.push({ mesh: m, near: m.geometry, far: m.geometry.userData.far }));
    this.far = false;
    this.flames = [...this.model.scooter.rear.children, ...this.model.scooter.lift.children];
    this.joints = copyPose({}, BASE_POSES.ride);
    this.target = {};
    this.roll = 0;
    this.driftYaw = 0;
    this.bobPhase = Math.random() * Math.PI * 2;
  }

  /** Draws the rider of the small cubes or of their coarser twins. */
  setFar(far) {
    if (far === this.far) return;
    this.far = far;
    for (const t of this.twins) t.mesh.geometry = far ? t.far : t.near;
  }

  /** `far`: metres from the camera beyond which the rider is drawn of bigger cubes (Game.farDistance). */
  update(rider, ctx, time, dt, far = Infinity) {
    const m = this.model;
    this.dt = dt;
    this.setFar(ctx.camera.position.distanceTo(rider.pos) > far * (this.far ? CONFIG.voxels.far.hysteresis : 1));
    const onScooter = rider.mode === 'fly' || rider.mode === 'bench';
    const speed01 = clamp(Math.abs(rider.speed) / F.maxSpeed, 0, 1.5);

    // Root transform
    if (onScooter) {
      const bob = Math.sin(time * 2.2 + this.bobPhase) * F.bob * Math.max(0, 1 - speed01);
      m.root.position.set(rider.pos.x, rider.pos.y + bob, rider.pos.z);
      // Bank into turns and slides; in a drift A/D is the drift key, so it adds no extra lean.
      const strafeBank = rider.drift.active ? 0 : rider.intent.strafe * F.strafeBank * DEG;
      const bank = clamp(-rider.turnRate * F.bankPerTurn + strafeBank, -F.maxBank * DEG, F.maxBank * DEG);
      this.roll = damp(this.roll, bank, 6, dt);
      m.root.rotation.set(-rider.pitch, rider.yaw, this.roll, 'YXZ');
    } else {
      m.root.position.copy(rider.pos);
      m.root.rotation.set(0, rider.yaw, 0, 'YXZ');
      this.roll = 0;
    }

    // Body: tumble, tricks, drift swing, lying down
    this.driftYaw = damp(this.driftYaw, rider.drift.active ? -rider.drift.dir * CONFIG.drift.sideYaw * DEG : 0, 8, dt);
    if (rider.stun > 0) {
      const s = Math.min(1, rider.stun / 0.5); // wobbles hard, then settles
      m.body.rotation.set(Math.sin(time * 11) * 0.55 * s, Math.sin(time * 7) * 0.35 * s, Math.sin(time * 9) * 0.85 * s);
    } else if (rider.mode === 'down') m.body.rotation.set(-Math.PI / 2, 0, 0);
    else m.body.rotation.set(rider.trickRotation.x, rider.trickRotation.y + this.driftYaw + rider.anim.spin * A.spin, rider.trickRotation.z); // a spin-out unwinds to a stop
    m.scooter.group.visible = onScooter;
    this.updateJets(rider, time, speed01);
    m.cape.rotation.x = onScooter ? 0.2 + Math.min(speed01, 1.2) * 1.05 + Math.sin(time * 14 + this.bobPhase) * 0.12 * (0.3 + speed01) : 0.15;

    this.pose(rider, ctx, time, speed01);
    const k = dampFactor(A.blend, dt);
    for (const j of JOINTS) this.joints[j] += (this.target[j] - this.joints[j]) * k;
    this.applyJoints();

    // Scooter on the ground, bubble, marker, shadow
    const scooterDown = rider.mode === 'down' || rider.mode === 'walk' || rider.mode === 'mount';
    this.groundScooter.visible = scooterDown;
    this.scooterRing.visible = scooterDown && rider.mode !== 'mount';
    if (scooterDown) {
      this.groundScooter.position.set(rider.scooterPos.x, rider.scooterPos.y + G.groundScooter, rider.scooterPos.z);
      this.groundScooter.rotation.set(0, rider.scooterYaw, 0);
      this.scooterRing.position.set(rider.scooterPos.x, rider.scooterPos.y + 0.08, rider.scooterPos.z);
      this.scooterRing.scale.setScalar(1 + Math.sin(time * 5) * 0.12);
    }
    this.bubble.visible = rider.untouchable; // typing, or a warden's protected throw-out
    if (rider.untouchable) {
      this.bubble.position.copy(rider.pos);
      this.bubble.scale.setScalar(1 + Math.sin(time * 5) * 0.04);
      this.bubble.rotation.y = time * 0.4;
    }
    if (this.marker) {
      // Only needed when the camera is not right behind you (bench, free look from afar, crowds).
      this.marker.position.set(rider.pos.x, rider.pos.y + 2.7, rider.pos.z);
      this.marker.visible = ctx.camera.position.distanceTo(rider.pos) > 12;
    }
    placeShadow(this.shadow, rider.pos, ctx.pitch);
  }

  /**
   * The jets: the rear flames grow with the speed (longest while boosting), the lift flames burn hardest while
   * hovering; both flicker, and splutter after a botched rocket start. Missiles sit on the rails as loaded.
   */
  updateJets(rider, time, speed01) {
    const { rear, lift, rails, parts } = this.model.scooter;
    const flicker = 1 + Math.sin(time * J.flickerSpeed + this.bobPhase) * J.flicker;
    const power = rider.stall > 0 ? Math.abs(Math.sin(time * J.stallSpeed)) : flicker;
    const boost = rider.boosting || rider.turbo.time > 0;
    rear.scale.z = Math.max(0.01, (boost ? J.length[2] : lerp(J.length[0], J.length[1], clamp(speed01, 0, 1))) * power);
    lift.scale.y = Math.max(0.01, lerp(J.liftLength[1], J.liftLength[0], clamp(speed01, 0, 1)) * power);
    // The flames spin round their axis and breathe a little wider and thinner: they crackle.
    const spin = time * J.spin + this.bobPhase;
    const breathe = 1 + Math.sin(time * J.flickerSpeed * 0.7 + this.bobPhase) * J.flicker;
    for (const flame of this.flames) {
      flame.rotation.z = spin;
      flame.scale.set(breathe, breathe, 1);
    }
    rails.forEach((m, i) => (m.visible = i < rider.ammo.length));
    // The handlebars and the rudder follow the turning (left is positive).
    const steer = clamp(rider.turnRate / (SC.turn.full * DEG), -1, 1);
    if (parts.bars) parts.bars.rotation.y = damp(parts.bars.rotation.y, steer * SC.turn.bars * DEG, A.steer, this.dt);
    if (parts.rudder) parts.rudder.rotation.y = damp(parts.rudder.rotation.y, -steer * SC.turn.rudder * DEG, A.steer, this.dt);
  }

  /** Picks the target joint angles: a base pose for the rider's state plus blended actions. */
  pose(rider, ctx, time, speed01) {
    const t = this.target;
    if (rider.mode === 'down') return copyPose(t, BASE_POSES.lying);
    if (rider.mode === 'mount') return blendPose(copyPose(t, BASE_POSES.crouch), ACTION_POSES.pickup, 1);
    if (rider.mode === 'walk') {
      copyPose(t, BASE_POSES.stand);
      const phase = (time / A.walkCycle) * Math.PI * 2;
      const moving = clamp(Math.hypot(rider.vel.x, rider.vel.z) / CONFIG.ground.walkSpeed, 0, 1);
      const swing = Math.sin(phase) * 0.6 * moving;
      t['legL.fwd'] = swing;
      t['legR.fwd'] = -swing;
      t['legL.knee'] = Math.max(0, -Math.sin(phase)) * 0.7 * moving;
      t['legR.knee'] = Math.max(0, Math.sin(phase)) * 0.7 * moving;
      t['armL.fwd'] = -swing * 0.8;
      t['armR.fwd'] = swing * 0.8;
      return t;
    }

    copyPose(t, BASE_POSES.ride);
    blendPose(t, BASE_POSES.hover, 1 - clamp(speed01, 0, 1));
    // Alive while hovering: breathing, and a slow look round.
    const calm = 1 - clamp(speed01, 0, 1);
    t['spine.lean'] += Math.sin(time * A.breath[0] + this.bobPhase) * A.breath[1];
    t['head.yaw'] += Math.sin(time * A.lookAround[0] + this.bobPhase) * A.lookAround[1] * calm;
    const a = rider.anim;
    if (rider.stun > 0 || a.spin > 0) return blendPose(t, ACTION_POSES.flail, 1);
    if (rider.mode === 'bench') return blendPose(t, ACTION_POSES.bench, 1);
    if (rider.boosting || rider.turbo.time > 0) blendPose(t, ACTION_POSES.tuck, 0.8);
    if (rider.speed < -0.5) blendPose(t, ACTION_POSES.backpedal, 1);
    else if (rider.role === 'warden' && speed01 < 0.4) blendPose(t, ACTION_POSES.guard, 1 - speed01 / 0.4);
    if (rider.drift.active) {
      t['spine.side'] += rider.drift.dir * 0.15; // lean into the slide, outer knee out
      t[rider.drift.dir > 0 ? 'legL.out' : 'legR.out'] += 0.5;
    }
    this.lookAtInterest(rider, ctx, t);
    if (rider.hasComet) blendPose(t, ACTION_POSES.hold, 1);
    if (rider.charge01 > 0) blendPose(t, ACTION_POSES.windup, rider.charge01);
    if (a.throw > 0) blendPose(t, ACTION_POSES.throw, a.throw / A.throw);
    if (a.catch > 0) blendPose(t, ACTION_POSES.catch, a.catch / A.catch);
    if (rider.role === 'warden' && !rider.hasComet) {
      const c = ctx.comet;
      const near = !c.holder && c.pos.distanceTo(rider.pos) < 16;
      if (near || rider.trick?.def.reach) blendPose(t, ACTION_POSES.block, 1);
    }
    if (rider.reaching) blendPose(t, ACTION_POSES.reach, 1);
    if (rider.shoveTime > 0) blendPose(t, ACTION_POSES.shove, 1);
    if (rider.shield) blendPose(t, ACTION_POSES.type, 1);
    if (a.cheer > 0) {
      blendPose(t, ACTION_POSES.cheer, Math.min(1, a.cheer * 2));
      t['armL.out'] += Math.sin(time * 12) * 0.3;
      t['armR.out'] += Math.sin(time * 12 + 1) * 0.3;
    }
    return t;
  }

  /** Turns head (and a little of the chest) towards what this rider cares about. */
  lookAtInterest(rider, ctx, t) {
    let target = null;
    if (ctx.comet.holder !== rider && !ctx.comet.dead) target = ctx.comet.pos;
    if (!target) return;
    look.subVectors(target, rider.pos);
    const dist = look.length();
    if (dist < 0.5 || dist > 70) return;
    const yaw = wrapAngle(yawOf(look) - rider.yaw);
    if (Math.abs(yaw) > 2.2) return; // behind: keep looking ahead
    const pitch = pitchOf(look) - rider.pitch;
    t['head.yaw'] += clamp(yaw, -1.1, 1.1) * 0.75;
    t['spine.twist'] += clamp(yaw, -1.1, 1.1) * 0.25;
    t['head.pitch'] -= clamp(pitch, -0.6, 0.6) * 0.8;
  }

  applyJoints() {
    poseModel(this.model, this.joints);
  }
}

/** Turns the joints of a rider model (createRiderModel) to `j` (a pose of riderPoses.js, every joint set). */
export function poseModel(m, j) {
  m.spine.rotation.set(j['spine.lean'], j['spine.twist'], j['spine.side']);
  m.head.rotation.set(j['head.pitch'], j['head.yaw'], 0);
  for (const [side, s] of [['L', 1], ['R', -1]]) {
    const arm = m.arms[side];
    arm.shoulder.rotation.set(-j[`arm${side}.fwd`], 0, j[`arm${side}.out`] * s);
    arm.elbow.rotation.x = -j[`arm${side}.elbow`];
    const leg = m.legs[side];
    leg.hip.rotation.set(-j[`leg${side}.fwd`], 0, j[`leg${side}.out`] * s);
    leg.knee.rotation.x = j[`leg${side}.knee`];
  }
}
