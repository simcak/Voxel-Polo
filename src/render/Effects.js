import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { rand } from '../core/math.js';

const G = CONFIG.graphics;
const color = new THREE.Color();

/** One pooled Points object: a ring buffer of square particles sharing one size (one draw call). */
class ParticlePool {
  constructor(scene, count, size) {
    this.count = count;
    this.limit = count;            // slots in use (the graphics quality may use fewer)
    this.next = 0;
    this.pos = new Float32Array(count * 3).fill(-1000);
    this.vel = new Float32Array(count * 3);
    this.life = new Float32Array(count);
    this.gravity = new Float32Array(count);
    this.drag = new Float32Array(count);
    const geometry = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage);
    this.colAttr = new THREE.BufferAttribute(new Float32Array(count * 3).fill(1), 3).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('position', this.posAttr);
    geometry.setAttribute('color', this.colAttr);
    this.points = new THREE.Points(geometry, new THREE.PointsMaterial({ size, vertexColors: true }));
    this.points.frustumCulled = false;
    scene.add(this.points);
  }

  spawn(p, v, hex, life, gravity = 0, drag = 1) {
    const i = this.next % this.limit;
    this.next = (i + 1) % this.limit;
    this.pos.set([p.x, p.y, p.z], i * 3);
    this.vel.set([v.x, v.y, v.z], i * 3);
    color.set(hex);
    this.colAttr.array.set([color.r, color.g, color.b], i * 3);
    this.life[i] = life;
    this.gravity[i] = gravity;
    this.drag[i] = drag;
  }

  update(dt) {
    for (let i = 0; i < this.count; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      const k = i * 3;
      if (this.life[i] <= 0) {
        this.pos[k + 1] = -1000;
        continue;
      }
      const d = Math.max(0, 1 - this.drag[i] * dt);
      this.vel[k] *= d;
      this.vel[k + 1] = this.vel[k + 1] * d + this.gravity[i] * dt;
      this.vel[k + 2] *= d;
      this.pos[k] += this.vel[k] * dt;
      this.pos[k + 1] += this.vel[k + 1] * dt;
      this.pos[k + 2] += this.vel[k + 2] * dt;
    }
    this.posAttr.needsUpdate = true;
    this.colAttr.needsUpdate = true;
  }
}

/**
 * Square "pixel" particles and camera speed lines. Big squares for bursts and confetti,
 * small ones for sparks, trails and dust (they often fly close to the camera).
 */
export class Effects {
  constructor(scene, camera) {
    const n = G.maxParticles;
    this.coarse = new ParticlePool(scene, Math.ceil(n * 0.6), 0.32);
    this.fine = new ParticlePool(scene, Math.ceil(n * 0.4), 0.14);
    this.createSpeedLines(camera);
  }

  /** Uses this share of graphics.maxParticles (the graphics quality); particles beyond it just fade out. */
  setLimit(share) {
    for (const pool of [this.coarse, this.fine]) pool.limit = Math.max(1, Math.round(pool.count * share));
  }

  burst(p, colors, { count = 16, speed = 6, life = 0.8, gravity = -4, drag = 1.5 } = {}) {
    const list = Array.isArray(colors) ? colors : [colors];
    const v = new THREE.Vector3();
    for (let k = 0; k < count; k++) {
      v.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().multiplyScalar(speed * rand(0.4, 1));
      this.coarse.spawn(p, v, list[k % list.length], life * rand(0.6, 1.2), gravity, drag);
    }
  }

  /** A spark that keeps pace with a moving rider (so it never streaks past the camera). */
  spark(p, vel, hex, life = 0.25) {
    this.fine.spawn(p, { x: vel.x * 0.85 + rand(-2, 2), y: vel.y * 0.85 + rand(-1, 1.5), z: vel.z * 0.85 + rand(-2, 2) }, hex, life, -14, 0);
  }

  /** Little stars rising over a dazed rider's head. */
  daze(p, hex) {
    this.fine.spawn({ x: p.x + rand(-0.5, 0.5), y: p.y + 1, z: p.z + rand(-0.5, 0.5) }, { x: rand(-0.8, 0.8), y: rand(0.6, 1.2), z: rand(-0.8, 0.8) }, hex, 0.7, 0, 0.5);
  }

  /** A lingering puff behind a ball or rider. `big` uses the coarse squares (easier to see from afar). */
  trail(p, hex, life = 0.5, big = false) {
    (big ? this.coarse : this.fine).spawn(p, { x: rand(-0.4, 0.4), y: rand(-0.4, 0.4), z: rand(-0.4, 0.4) }, hex, life, 0, 2);
  }

  createSpeedLines(camera) {
    const n = G.speedLines;
    this.lineData = Array.from({ length: n }, () => this.randomLine({}));
    this.linePos = new Float32Array(n * 6);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(this.linePos, 3).setUsage(THREE.DynamicDrawUsage));
    this.lineMaterial = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, fog: false });
    this.lines = new THREE.LineSegments(geometry, this.lineMaterial);
    this.lines.frustumCulled = false;
    camera.add(this.lines);
  }

  randomLine(line, z = rand(-45, -3)) {
    const a = rand(0, Math.PI * 2);
    const r = rand(2.2, 7);
    line.x = Math.cos(a) * r;
    line.y = Math.sin(a) * r * 0.7;
    line.z = z;
    return line;
  }

  update(dt, speed, speed01) {
    this.coarse.update(dt);
    this.fine.update(dt);

    // Speed lines fade in above cruising speed.
    const intensity = Math.max(0, (speed01 - 0.25) / 0.75);
    this.lineMaterial.opacity = intensity * 0.7;
    this.lines.visible = intensity > 0.01;
    if (!this.lines.visible) return;
    const len = 0.6 + speed * 0.09;
    this.lineData.forEach((l, i) => {
      l.z += speed * 1.6 * dt;
      if (l.z > -1.5) this.randomLine(l, -45);
      this.linePos.set([l.x, l.y, l.z, l.x, l.y, l.z - len], i * 6);
    });
    this.lines.geometry.attributes.position.needsUpdate = true;
  }
}
