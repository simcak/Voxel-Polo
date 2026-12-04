import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { TAU, rand } from '../core/math.js';
import { voxelMaterials } from './materials.js';

// ─────────────────────────────────────────────────────────────────────────────
//  EFFECTS · everything that flies off and fades away
//
//  Particles (square "pixels" that shrink or grow and fade out): `soft` ones are dust, smoke and splashes, `glow`
//  ones add light (sparks, fire, stars). Cubes are little voxels that tumble, fall and bounce (confetti, debris).
//  Rings are shock waves that grow and fade. Rockets climb and burst into fireworks. A flash lights up the place
//  of a blast for a moment. All of it is pooled: nothing is created while you play.
//  How they look: CONFIG.effects. When they happen: core/feedback.js.
// ─────────────────────────────────────────────────────────────────────────────

const G = CONFIG.graphics;
const E = CONFIG.effects;
const color = new THREE.Color();
const dummy = new THREE.Object3D();
const v = new THREE.Vector3();
const at = new THREE.Vector3();
const buffer = new THREE.Vector2();

/** Square particles that face the camera; size in metres, faded by their alpha. One draw call per pool. */
function particleMaterial(additive) {
  return new THREE.ShaderMaterial({
    uniforms: { scale: { value: 1 }, ...THREE.UniformsLib.fog },
    vertexShader: /* glsl */ `
      attribute vec3 color;
      attribute vec2 look; // size (m), alpha
      uniform float scale;
      varying vec3 vColor;
      varying float vAlpha;
      #include <fog_pars_vertex>
      void main() {
        vColor = color;
        vAlpha = look.y;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = look.x * scale / -mvPosition.z;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vAlpha;
      #include <fog_pars_fragment>
      void main() {
        gl_FragColor = vec4(vColor, vAlpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
    transparent: true,
    depthWrite: false,
    fog: true,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
}

/** A ring buffer of particles: position, velocity, life, size from → to, colour, gravity, drag. */
class ParticlePool {
  constructor(scene, count, additive) {
    this.count = count;
    this.limit = count;            // slots in use (the graphics quality may use fewer)
    this.next = 0;
    this.pos = new Float32Array(count * 3).fill(-1000);
    this.vel = new Float32Array(count * 3);
    this.col = new Float32Array(count * 3);
    this.look = new Float32Array(count * 2);
    this.life = new Float32Array(count);
    this.maxLife = new Float32Array(count).fill(1);
    this.size = new Float32Array(count * 2);
    this.gravity = new Float32Array(count);
    this.drag = new Float32Array(count);
    const geometry = new THREE.BufferGeometry();
    this.attrs = {
      position: new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage),
      color: new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage),
      look: new THREE.BufferAttribute(this.look, 2).setUsage(THREE.DynamicDrawUsage),
    };
    for (const [name, attr] of Object.entries(this.attrs)) geometry.setAttribute(name, attr);
    this.material = particleMaterial(additive);
    this.points = new THREE.Points(geometry, this.material);
    this.points.frustumCulled = false;
    scene.add(this.points);
  }

  /** `size`: [from, to] metres; `glow`: brightness (above 1 blooms). */
  spawn(p, vel, hex, life, { gravity = 0, drag = 1, size = [0.3, 0.1], glow = 1 } = {}) {
    const i = this.next % this.limit;
    this.next = (i + 1) % this.limit;
    const k = i * 3;
    this.pos[k] = p.x;
    this.pos[k + 1] = p.y;
    this.pos[k + 2] = p.z;
    this.vel[k] = vel.x;
    this.vel[k + 1] = vel.y;
    this.vel[k + 2] = vel.z;
    color.set(hex).multiplyScalar(glow);
    this.col[k] = color.r;
    this.col[k + 1] = color.g;
    this.col[k + 2] = color.b;
    this.life[i] = this.maxLife[i] = life;
    this.size[i * 2] = size[0];
    this.size[i * 2 + 1] = size[1];
    this.dirty = true;
    this.gravity[i] = gravity;
    this.drag[i] = drag;
  }

  /** Moves the living particles; no upload once all of them are gone. */
  update(dt, scale) {
    this.material.uniforms.scale.value = scale;
    if (!this.dirty) return;
    let alive = false;
    for (let i = 0; i < this.count; i++) {
      if (this.life[i] <= 0) continue;
      alive = true;
      this.life[i] -= dt;
      const k = i * 3;
      if (this.life[i] <= 0) {
        this.pos[k + 1] = -1000;
        this.look[i * 2 + 1] = 0;
        continue;
      }
      const d = Math.max(0, 1 - this.drag[i] * dt);
      this.vel[k] *= d;
      this.vel[k + 1] = this.vel[k + 1] * d + this.gravity[i] * dt;
      this.vel[k + 2] *= d;
      this.pos[k] += this.vel[k] * dt;
      this.pos[k + 1] += this.vel[k + 1] * dt;
      this.pos[k + 2] += this.vel[k + 2] * dt;
      const t = 1 - this.life[i] / this.maxLife[i];  // 0 → 1 over its life
      this.look[i * 2] = this.size[i * 2] + (this.size[i * 2 + 1] - this.size[i * 2]) * t;
      this.look[i * 2 + 1] = Math.min(1, t * E.fadeIn) * (1 - t * t);
    }
    this.dirty = alive; // the frame the last one died still uploads, so it disappears
    for (const attr of Object.values(this.attrs)) attr.needsUpdate = true;
  }
}

/**
 * Little cubes that tumble, fall and bounce off the ground, shrinking away at the end: lit (debris) or in their own
 * bright colour (confetti, `lit` false).
 */
class CubePool {
  constructor(scene, count, lit) {
    this.count = count;
    this.limit = count;
    this.next = 0;
    const material = lit ? voxelMaterials().solid.clone() : new THREE.MeshBasicMaterial();
    material.vertexColors = false;
    this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), material, count);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.items = Array.from({ length: count }, () => ({
      life: 0, max: 1, pos: new THREE.Vector3(), vel: new THREE.Vector3(), rot: new THREE.Euler(), spin: new THREE.Vector3(),
      size: new THREE.Vector3(), flutter: 0,
    }));
    for (let i = 0; i < count; i++) this.hide(i);
    this.mesh.setColorAt(0, color.set('#ffffff'));
    scene.add(this.mesh);
  }

  hide(i) {
    dummy.scale.setScalar(0);
    dummy.updateMatrix();
    this.mesh.setMatrixAt(i, dummy.matrix);
  }

  /** `size`: [x, y, z] metres; `flutter`: confetti sways and falls slowly (its drag in the air). */
  spawn(p, vel, hex, life, size, flutter = 0) {
    const i = this.next % this.limit;
    this.next = (i + 1) % this.limit;
    const c = this.items[i];
    c.life = c.max = life;
    c.pos.copy(p);
    c.vel.copy(vel);
    c.rot.set(rand(0, TAU), rand(0, TAU), rand(0, TAU));
    c.spin.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(E.cubes.spin);
    c.size.set(...size);
    c.flutter = flutter;
    this.mesh.setColorAt(i, color.set(hex));
    this.mesh.instanceColor.needsUpdate = true;
    this.dirty = true;
  }

  /** Moves the living cubes; no upload once all of them are gone. */
  update(dt, ground) {
    if (!this.dirty) return;
    const C = E.cubes;
    let alive = false;
    for (let i = 0; i < this.count; i++) {
      const c = this.items[i];
      if (c.life <= 0) continue;
      alive = true;
      c.life -= dt;
      if (c.life <= 0) {
        this.hide(i);
        continue;
      }
      const drag = Math.max(0, 1 - (C.drag + c.flutter) * dt);
      c.vel.multiplyScalar(drag);
      c.vel.y += C.gravity * dt;
      if (c.flutter) c.vel.x += Math.sin(c.life * C.sway + i) * c.flutter * dt; // confetti sways as it falls
      c.pos.addScaledVector(c.vel, dt);
      const floor = ground(c.pos) + c.size.y / 2;
      if (c.pos.y < floor) {
        c.pos.y = floor;
        c.vel.y = Math.abs(c.vel.y) * C.bounce;
        c.vel.x *= C.friction;
        c.vel.z *= C.friction;
        c.spin.multiplyScalar(C.friction);
      }
      c.rot.x += c.spin.x * dt;
      c.rot.y += c.spin.y * dt;
      c.rot.z += c.spin.z * dt;
      const shrink = Math.min(1, c.life / C.shrink);
      dummy.position.copy(c.pos);
      dummy.rotation.copy(c.rot);
      dummy.scale.copy(c.size).multiplyScalar(shrink);
      dummy.updateMatrix();
      this.mesh.setMatrixAt(i, dummy.matrix);
    }
    this.dirty = alive;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/** Shock waves: flat glowing rings that grow and fade, lying down or facing the camera. */
class RingPool {
  constructor(scene, count) {
    const geometry = new THREE.RingGeometry(0.82, 1, 32);
    this.items = Array.from({ length: count }, () => {
      const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
      mesh.visible = false;
      scene.add(mesh);
      return { mesh, life: 0, max: 1, radius: 1, glow: 1, base: new THREE.Color(), face: false };
    });
    this.next = 0;
  }

  spawn(p, hex, { radius = 6, life = 0.5, glow = 2, flat = false } = {}) {
    const r = this.items[this.next];
    this.next = (this.next + 1) % this.items.length;
    Object.assign(r, { life, max: life, radius, glow, face: !flat });
    r.base.set(hex);
    r.mesh.position.copy(p);
    r.mesh.rotation.set(flat ? -Math.PI / 2 : 0, 0, 0);
    r.mesh.visible = true;
  }

  update(dt, camera) {
    for (const r of this.items) {
      if (r.life <= 0) continue;
      r.life -= dt;
      r.mesh.visible = r.life > 0;
      const t = 1 - r.life / r.max;
      r.mesh.scale.setScalar(Math.max(0.01, r.radius * (1 - (1 - t) ** 3)));   // fast out, then slower
      r.mesh.material.color.copy(r.base).multiplyScalar(r.glow * (1 - t) ** 2);
      if (r.face) r.mesh.quaternion.copy(camera.quaternion);
    }
  }
}

/**
 * Square "pixel" particles, tumbling cubes, shock-wave rings, fireworks, a flash of light and the camera's speed
 * lines. The API is small on purpose: burst, spark, daze, trail, debris, confetti, ring, fireworks, flash.
 */
export class Effects {
  constructor(scene, camera, renderer) {
    const n = G.maxParticles;
    this.camera = camera;
    this.renderer = renderer;
    this.soft = new ParticlePool(scene, Math.ceil(n * E.share.soft), false);
    this.glow = new ParticlePool(scene, Math.ceil(n * E.share.glow), true);
    this.cubes = new CubePool(scene, E.cubes.count, true);
    this.cards = new CubePool(scene, E.confetti.pool, false);
    this.rings = new RingPool(scene, E.rings.count);
    this.rockets = [];
    this.ground = () => 0;         // the height of the ground under a point (the world sets the pitch's)
    this.light = new THREE.PointLight('#ffffff', 0, E.flash.range, E.flash.decay);
    scene.add(this.light);
    this.createSpeedLines(camera);
  }

  /** Uses this share of graphics.maxParticles (the graphics quality); particles beyond it just fade out. */
  setLimit(share) {
    for (const pool of [this.soft, this.glow, this.cubes, this.cards]) pool.limit = Math.max(1, Math.round(pool.count * share));
  }

  /** Particles flying out from `p`: { count, speed, life, gravity, drag, size, glow } (CONFIG.feedback.bursts). */
  burst(p, colors, { count = 16, speed = 6, life = 0.8, gravity = -4, drag = 1.5, size = E.burst.size, glow = 0 } = {}) {
    const list = Array.isArray(colors) ? colors : [colors];
    const pool = glow ? this.glow : this.soft;
    for (let k = 0; k < count; k++) {
      v.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().multiplyScalar(speed * rand(0.4, 1));
      pool.spawn(p, v, list[k % list.length], life * rand(0.6, 1.2), { gravity, drag, size, glow: glow || 1 });
    }
  }

  /** A glowing spark that keeps pace with a moving rider (so it never streaks past the camera). */
  spark(p, vel, hex, life = 0.25) {
    const S = E.spark;
    v.set(vel.x * S.keep + rand(-2, 2), vel.y * S.keep + rand(-1, 1.5), vel.z * S.keep + rand(-2, 2));
    this.glow.spawn(p, v, hex, life, { gravity: S.gravity, drag: 0, size: S.size, glow: S.glow });
  }

  /** Little stars rising over a dazed rider's head. */
  daze(p, hex) {
    v.set(rand(-0.8, 0.8), rand(0.6, 1.2), rand(-0.8, 0.8));
    this.glow.spawn({ x: p.x + rand(-0.5, 0.5), y: p.y + 1, z: p.z + rand(-0.5, 0.5) }, v, hex, E.daze.life, { drag: 0.5, size: E.daze.size, glow: E.daze.glow });
  }

  /** A lingering puff behind a ball or rider that grows as it fades. `big`: easier to see from afar (smoke). */
  trail(p, hex, life = 0.5, big = false) {
    v.set(rand(-0.4, 0.4), rand(-0.4, 0.4), rand(-0.4, 0.4));
    this.soft.spawn(p, v, hex, life, { drag: 2, size: big ? E.trail.big : E.trail.small });
  }

  /** Lit cubes blown out of `p` (a blast, a crash): { count, speed, life, size } (CONFIG.effects.debris). */
  debris(p, colors, { count, speed, life, size } = E.debris) {
    for (let k = 0; k < count; k++) {
      v.set(rand(-1, 1), rand(0, 1.2), rand(-1, 1)).normalize().multiplyScalar(speed * rand(0.5, 1));
      const s = size * rand(0.5, 1.2);
      this.cubes.spawn(p, v, colors[k % colors.length], life * rand(0.7, 1.2), [s, s, s]);
    }
  }

  /** Confetti: flat little cards that rain down and sway (a goal, a win). */
  confetti(p, colors, { count, spread, speed, life, size } = E.confetti) {
    for (let k = 0; k < count; k++) {
      at.set(p.x + rand(-spread, spread), p.y + rand(0, spread / 2), p.z + rand(-spread, spread));
      v.set(rand(-1, 1), rand(0.2, 1), rand(-1, 1)).multiplyScalar(speed);
      this.cards.spawn(at, v, colors[k % colors.length], life * rand(0.7, 1.2), size, E.confetti.flutter);
    }
  }

  /** A shock wave out of `p`: { radius, life, glow, flat } (lying on the ground when flat). */
  ring(p, hex, options) {
    this.rings.spawn(p, hex, options);
  }

  /** Rockets from `from` (points round the stands) bursting into fireworks of `colors` (CONFIG.effects.fireworks). */
  fireworks(from, colors) {
    const F = E.fireworks;
    from.forEach((p, k) => this.rockets.push({
      pos: p.clone(), vel: new THREE.Vector3(rand(-1, 1), F.climb, rand(-1, 1)), fuse: F.fuse * rand(0.7, 1.3) + k * F.stagger, color: colors[k % colors.length],
    }));
  }

  /** A moment of light at `p` (a blast, a goal). */
  flash(p, hex, strength = 1) {
    this.light.position.copy(p);
    this.light.color.set(hex);
    this.light.intensity = E.flash.intensity * strength;
  }

  updateRockets(dt) {
    const F = E.fireworks;
    for (const r of this.rockets) {
      r.fuse -= dt;
      r.vel.y += E.cubes.gravity * F.gravity * dt;
      r.pos.addScaledVector(r.vel, dt);
      this.glow.spawn(r.pos, v.set(0, -2, 0), F.tail, F.tailLife, { size: F.tailSize, glow: F.glow });
      if (r.fuse > 0) continue;
      for (let k = 0; k < F.sparks; k++) {
        v.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().multiplyScalar(F.speed * rand(0.8, 1));
        this.glow.spawn(r.pos, v, k % 3 ? r.color : F.tail, F.life * rand(0.7, 1.2), { gravity: F.fall, drag: F.drag, size: F.size, glow: F.glow });
      }
      this.rings.spawn(r.pos, r.color, F.ring);
    }
    this.rockets = this.rockets.filter((r) => r.fuse > 0);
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
    // Pixels per metre at one metre away: particles keep their size in metres whatever the screen.
    const scale = this.renderer.getDrawingBufferSize(buffer).y / (2 * Math.tan((this.camera.fov * Math.PI) / 360));
    this.soft.update(dt, scale);
    this.glow.update(dt, scale);
    this.cubes.update(dt, this.ground);
    this.cards.update(dt, this.ground);
    this.rings.update(dt, this.camera);
    this.updateRockets(dt);
    this.light.intensity = Math.max(0, this.light.intensity - E.flash.fade * E.flash.intensity * dt);

    // Speed lines fade in above cruising speed.
    const intensity = Math.max(0, (speed01 - 0.25) / 0.75);
    this.lineMaterial.opacity = intensity * 0.7;
    this.lines.visible = intensity > 0.01;
    if (!this.lines.visible) return;
    const len = 0.6 + speed * 0.09;
    this.lineData.forEach((l, i) => {
      l.z += speed * 1.6 * dt;
      if (l.z > -1.5) this.randomLine(l, -45);
      const k = i * 6;
      this.linePos[k] = this.linePos[k + 3] = l.x;
      this.linePos[k + 1] = this.linePos[k + 4] = l.y;
      this.linePos[k + 2] = l.z;
      this.linePos[k + 5] = l.z - len;
    });
    this.lines.geometry.attributes.position.needsUpdate = true;
  }
}
