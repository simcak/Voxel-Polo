import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { unlit } from '../render/materials.js';

const CH = CONFIG.challenges;

/**
 * The rings of the RINGS challenges of the city (GET /challenges), always there to see the course; during a run the
 * ring to fly through next glows and pulses and the ones behind you are gone.
 */
export class Rings {
  constructor(scene) {
    this.root = new THREE.Group();
    scene.add(this.root);
    this.items = [];              // { challengeId, index, mesh, material }
    this.key = '';
  }

  set(challenges) {
    const rings = challenges.filter((c) => c.kind === 'RINGS' && c.rings);
    const key = rings.map((c) => c.id).join();
    if (key === this.key) return;
    this.key = key;
    for (const item of this.items) item.material.dispose();
    this.root.clear();
    this.items = [];
    for (const c of rings) {
      c.rings.forEach((ring, index) => {
        const material = unlit(CH.colors.idle, { transparent: true, opacity: CH.opacity.idle, depthWrite: false });
        const mesh = new THREE.Mesh(new THREE.TorusGeometry(ring.radius, CH.tube, ...CH.segments), material);
        mesh.position.set(ring.position.x, ring.position.y, ring.position.z);
        mesh.rotation.y = ring.yaw; // the torus faces +z: turned by the yaw it faces the way to fly through
        this.root.add(mesh);
        this.items.push({ challengeId: c.id, index, mesh, material });
      });
    }
  }

  /** run: { challengeId, next } of a challenge in progress, or null. */
  update(time, run, visible) {
    this.root.visible = visible;
    if (!visible) return;
    for (const item of this.items) {
      const mine = run && item.challengeId === run.challengeId;
      const next = mine && item.index === run.next;
      item.mesh.visible = !mine || item.index >= run.next;
      item.material.color.set(next ? CH.colors.next : CH.colors.idle);
      item.material.opacity = next ? CH.opacity.next : CH.opacity.idle;
      item.mesh.scale.setScalar(next ? 1 + Math.sin(time * CH.pulse[1]) * CH.pulse[0] : 1);
    }
  }
}
