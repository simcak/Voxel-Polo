import * as THREE from 'three';
import { createComet, createGlint, createShadow, createStinger, placeShadow } from './models.js';

const ahead = new THREE.Vector3();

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
  }
}

export class GlintView extends BallView {
  constructor() {
    const model = createGlint();
    super(model.group, 0.3);
    this.wings = model.wings;
    this.sparkle = model.sparkle;
  }

  update(glint, pitch, time) {
    super.update(glint, pitch);
    if (glint.vel.lengthSq() > 0.01) this.mesh.lookAt(ahead.copy(glint.pos).add(glint.vel));
    const flap = Math.sin(time * 42) * 0.9;
    this.wings[0].rotation.z = -flap;
    this.wings[1].rotation.z = flap;
    this.sparkle.scale.setScalar(0.04 + Math.abs(Math.sin(time * 6)) * 0.025);
  }
}
