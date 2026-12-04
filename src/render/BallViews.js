import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { TAU } from '../core/math.js';
import { createBeacon, createComet, createMissile, createShadow, placeShadow } from './models.js';

const C = CONFIG.balls.comet;
const CM = CONFIG.ballModels.comet;
const A = CONFIG.animation;
const ML = CONFIG.missiles.look;
const BL = CONFIG.beacons.look;
const P = CONFIG.palette;
const ahead = new THREE.Vector3();
const beaconColor = new THREE.Color(P.beacon);
const claimedColor = new THREE.Color(P.highlight);

/** What you see of a ball: its mesh, spin and blob shadow. Reads the ball entity, never changes it. */
class BallView {
  constructor(mesh, shadowSize) {
    this.mesh = mesh;
    this.shadow = createShadow(shadowSize);
    this.objects = [mesh, this.shadow];
  }

  update(ball, pitch) {
    this.mesh.visible = this.shadow.visible = ball.visible;
    this.mesh.position.copy(ball.pos);
    placeShadow(this.shadow, ball.pos, pitch);
  }
}

export class CometView extends BallView {
  constructor() {
    super(createComet(), C.shadow);
    this.holder = null;
    this.from = new THREE.Vector3();
    this.pull = 0;
  }

  update(comet, pitch, time, dt) {
    // Caught: it flies into the hand over a moment instead of jumping there, so every catch reads as one.
    if (comet.holder && comet.holder !== this.holder) {
      this.from.copy(this.mesh.position);
      this.pull = A.catchPull;
    }
    this.holder = comet.holder;
    this.pull = Math.max(0, this.pull - dt);
    super.update(comet, pitch);
    if (this.pull > 0) this.mesh.position.lerpVectors(comet.pos, this.from, this.pull / A.catchPull);
    this.mesh.rotation.x += comet.vel.length() * dt * C.spin;
    this.mesh.rotation.y += dt;
    // The seams breathe while it is free, and burn brighter the faster it flies.
    const fast = Math.min(1, comet.vel.length() / C.glowSpeed);
    const pulse = comet.holder ? 0 : (Math.sin(time * CM.pulse) * 0.5 + 0.5) * CM.pulseShare;
    this.mesh.userData.glow.color.setScalar(CONFIG.graphics.glow * (1 + pulse + fast * CM.fastShare));
  }
}

/**
 * Every missile in the air: a pool of models per team (the fins are in its colour), each pointing where it flies.
 * Missiles come and go, so the views are handed out afresh every frame.
 */
export class MissileViews {
  constructor(scene) {
    this.scene = scene;
    this.pools = new Map(); // team → [{ mesh, shadow }]
    this.used = new Map();  // team → views handed out this frame
  }

  update(missiles, pitch) {
    const { used } = this;
    used.clear();
    for (const m of missiles) {
      const pool = this.pools.get(m.team) ?? this.pools.set(m.team, []).get(m.team);
      const k = used.get(m.team) ?? 0;
      used.set(m.team, k + 1);
      if (!pool[k]) {
        const view = { mesh: createMissile(m.team), shadow: createShadow(ML.length) };
        view.mesh.scale.setScalar(ML.flight);
        this.scene.add(view.mesh, view.shadow);
        pool.push(view);
      }
      const { mesh, shadow } = pool[k];
      mesh.visible = shadow.visible = true;
      mesh.position.copy(m.pos);
      if (m.vel.lengthSq() > 0.01) mesh.lookAt(ahead.copy(m.pos).add(m.vel));
      placeShadow(shadow, m.pos, pitch);
    }
    for (const [team, pool] of this.pools) for (let k = used.get(team) ?? 0; k < pool.length; k++) pool[k].mesh.visible = pool[k].shadow.visible = false;
  }
}

/** A beacon: hidden while it waits, otherwise bobbing with a spinning ring; claimed, it glows in the highlight colour. */
export class BeaconView {
  constructor() {
    const model = createBeacon();
    this.model = model;
    this.objects = [model.group];
    this.phase = Math.random() * TAU;
  }

  update(beacon, time) {
    const { group, ring, column } = this.model;
    group.visible = beacon.state !== 'hidden';
    if (!group.visible) return;
    group.position.copy(beacon.pos);
    group.position.y += Math.sin(time * BL.bobSpeed + this.phase) * BL.bob;
    ring.rotation.set(Math.PI / 2, time * BL.spin * TAU, 0);
    ring.material.color.copy(beacon.state === 'claimed' ? claimedColor : beaconColor).multiplyScalar(BL.glow[1]);
    column.material.opacity = BL.opacity * (beacon.state === 'claimed' ? 0.5 + Math.abs(Math.sin(time * BL.pulse)) : 1);
  }
}
