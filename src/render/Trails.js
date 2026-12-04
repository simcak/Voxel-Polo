import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { clamp } from '../core/math.js';
import { teamKit } from '../rules/kits.js';

// Ribbons of light: two behind the jets of every rider that flies fast, one behind the Comet in flight. A ribbon
// remembers where its source was over the last `life` seconds and draws a strip through those points, turned to the
// camera, thinning and fading with age. How they look: CONFIG.lightTrails.

const T = CONFIG.lightTrails;
const F = CONFIG.flight;
const SC = CONFIG.scooter;
const toCamera = new THREE.Vector3();
const along = new THREE.Vector3();
const side = new THREE.Vector3();
const exit = new THREE.Vector3();
const tint = new THREE.Color();

class Ribbon {
  constructor(scene, hex, { width, glow }) {
    const n = T.points;
    this.width = width;
    this.color = new THREE.Color(hex).multiplyScalar(glow);
    this.samples = Array.from({ length: n }, () => ({ pos: new THREE.Vector3(), time: -Infinity, strength: 0 }));
    this.head = 0;                 // the newest sample
    this.pos = new Float32Array(n * 6);
    this.col = new Float32Array(n * 6);
    const index = [];
    for (let i = 0; i < n - 1; i++) index.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    geometry.setIndex(index);
    this.mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
      vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    }));
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
  }

  dispose(scene) {
    scene.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }

  /** A new point of the ribbon (only once the source has moved far enough or long enough). */
  push(p, time, strength) {
    const last = this.samples[this.head];
    if (last.pos.distanceToSquared(p) < T.step * T.step && time - last.time < T.every) {
      last.pos.copy(p); // keep the newest point at the source
      last.strength = strength;
      return;
    }
    this.head = (this.head + 1) % this.samples.length;
    const s = this.samples[this.head];
    s.pos.copy(p);
    s.time = time;
    s.strength = strength;
  }

  update(time, camera) {
    const n = this.samples.length;
    const { pos, col } = this;
    const fadeOf = (s) => (1 - clamp((time - s.time) / T.life, 0, 1)) * s.strength;
    const visible = this.samples.some((s) => fadeOf(s) > 0);
    // A faded ribbon stays hidden and its buffers stay as they are: no upload while nobody flies fast.
    this.mesh.visible = visible;
    if (!visible) return;
    for (let k = 0; k < n; k++) {
      const s = this.samples[(this.head - k + n) % n];
      const next = this.samples[(this.head - k - 1 + n) % n];
      const fade = fadeOf(s);
      // Across the ribbon: square to its direction and to the line of sight.
      along.subVectors(s.pos, next.pos);
      toCamera.subVectors(camera.position, s.pos);
      side.crossVectors(along, toCamera);
      const len = side.length();
      if (len > 1e-6) side.multiplyScalar((this.width * fade) / 2 / len);
      else side.set(0, 0, 0);
      const i = k * 6;
      pos[i] = s.pos.x + side.x;
      pos[i + 1] = s.pos.y + side.y;
      pos[i + 2] = s.pos.z + side.z;
      pos[i + 3] = s.pos.x - side.x;
      pos[i + 4] = s.pos.y - side.y;
      pos[i + 5] = s.pos.z - side.z;
      tint.copy(this.color).multiplyScalar(fade * fade);
      col[i] = col[i + 3] = tint.r;
      col[i + 1] = col[i + 4] = tint.g;
      col[i + 2] = col[i + 5] = tint.b;
    }
    this.mesh.geometry.attributes.position.needsUpdate = true;
    this.mesh.geometry.attributes.color.needsUpdate = true;
  }
}

/** Every ribbon of a match: rebuilt with the riders (setup), updated every frame (update). */
export class Trails {
  constructor(scene) {
    this.scene = scene;
    this.ribbons = new Map(); // rider → [ribbon per rear jet]
    this.comet = new Ribbon(scene, CONFIG.palette.comet, T.comet);
  }

  setup(riders) {
    // Every match builds new ribbons, so the old ones give their GPU buffers back.
    for (const list of this.ribbons.values()) for (const r of list) r.dispose(this.scene);
    this.ribbons.clear();
    for (const rider of riders) this.ribbons.set(rider, SC.jets.rear.map(() => new Ribbon(this.scene, teamKit(rider.team).light, T.jets)));
  }

  update(ctx, time) {
    const s = CONFIG.graphics.riderScale;
    for (const [rider, list] of this.ribbons) {
      const fast = clamp((Math.abs(rider.speed) - F.cruiseSpeed) / (F.boostSpeed - F.cruiseSpeed), 0, 1);
      const boost = rider.boosting || rider.turbo.time > 0 ? 1 : 0;
      const flying = rider.mode === 'fly' ? 1 : 0;
      const strength = flying * Math.max(fast, boost) * (rider === ctx.player ? T.own : 1);
      list.forEach((ribbon, i) => {
        const [x, y, z] = SC.jets.rear[i];
        exit.copy(rider.pos).addScaledVector(rider.right, -x * s).addScaledVector(rider.up, y * s).addScaledVector(rider.forward, z * s);
        ribbon.push(exit, time, strength);
        ribbon.update(time, ctx.camera);
      });
    }
    const c = ctx.comet;
    const speed = c.holder || c.dead ? 0 : clamp((c.vel.length() - T.comet.minSpeed) / T.comet.minSpeed, 0, 1);
    this.comet.push(c.pos, time, c.visible ? speed : 0);
    this.comet.update(time, ctx.camera);
  }
}
