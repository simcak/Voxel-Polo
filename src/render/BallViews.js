import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { TAU } from '../core/math.js';
import { createComet, createGlint, createShadow, createStinger, placeShadow } from './models.js';

const GLINT = CONFIG.balls.glint.look;
const TUMBLE_ACROSS = 0.7;       // the Glint's cube turns this much slower around its second axis (a tumble, not a spin)

const ahead = new THREE.Vector3();
const STRUGGLE = { amount: 0.12, speed: [47, 53, 41] }; // a caught Stinger shakes in the hands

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
    super(createComet(), 0.7);
  }

  update(comet, pitch, time, dt) {
    super.update(comet, pitch);
    this.mesh.rotation.x += comet.vel.length() * dt * 0.6;
    this.mesh.rotation.y += dt;
  }
}

export class StingerView extends BallView {
  constructor() {
    super(createStinger(), 0.8);
  }

  update(stinger, pitch, time, dt) {
    super.update(stinger, pitch);
    this.mesh.rotation.x += dt * 5;
    this.mesh.rotation.y += dt * 3;
    if (stinger.heldBy) {
      const [a, b, c] = STRUGGLE.speed;
      this.mesh.position.x += Math.sin(time * a) * STRUGGLE.amount;
      this.mesh.position.y += Math.sin(time * b) * STRUGGLE.amount;
      this.mesh.position.z += Math.sin(time * c) * STRUGGLE.amount;
    }
  }
}

export class GlintView extends BallView {
  constructor() {
    const model = createGlint();
    super(model.group, 0.3);
    this.cube = model.cube;
    this.wings = model.wings;
    this.sparkle = model.sparkle;
  }

  /** Faces where it flies, tumbles, flutters up and down with its wing beats (only seen, the ball stays put). */
  update(glint, pitch, time, dt) {
    super.update(glint, pitch);
    if (glint.vel.lengthSq() > 0.01) this.mesh.lookAt(ahead.copy(glint.pos).add(glint.vel));
    const beat = time * GLINT.flap * TAU;
    this.mesh.position.y += Math.sin(beat) * GLINT.flutter;
    this.cube.rotation.x += GLINT.spin * TAU * dt;
    this.cube.rotation.z += GLINT.spin * TAU * dt * TUMBLE_ACROSS;
    const flap = Math.sin(beat) * 0.9;
    this.wings[0].rotation.z = -flap;
    this.wings[1].rotation.z = flap;
    this.sparkle.scale.setScalar(0.04 + Math.abs(Math.sin(time * 6)) * 0.025);
  }
}
