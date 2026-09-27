import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { lerp, smoothstep } from '../core/math.js';
import { flat, pixelTexture } from '../render/materials.js';
import { DRAW_ORDER } from '../render/Renderer.js';

const W = CONFIG.world;
const P = CONFIG.palette;
// The shape of the hills: a few sine waves [x frequency, z frequency, x phase, z phase, weight] over each other.
const WAVES = [[1, 1.3, 0, Math.PI / 2, 1], [2.3, 1.9, 1.7, 0.4, 0.6]];
const DIAGONAL = { frequency: 4.1, weight: 0.3 };
const WEIGHT = WAVES.reduce((s, w) => s + w[4], DIAGONAL.weight);
const FLAT_EPSILON = 0.05;       // ground lower than this under the floor is lake bed
const color = new THREE.Color();

/**
 * The ground of an arena: flat around the stadium, rolling hills further out and an optional lake.
 * cfg (from CONFIG.arenas.*.terrain): { flat: { a, b }, hills: { amplitude, scale, from, full },
 * lake?: { x, z, rx, rz, depth, shore: [inner, outer], level }, colors?: { floor, low, high, bed } }.
 */
export class Terrain {
  constructor(cfg, scale) {
    this.flat = { a: cfg.flat.a * scale, b: cfg.flat.b * scale };
    this.hills = cfg.hills;
    this.lake = cfg.lake ? { ...cfg.lake, x: cfg.lake.x * scale, z: cfg.lake.z * scale } : null;
    this.colors = { floor: P.grass, low: P.grass, high: P.grassHigh, bed: P.shore, ...cfg.colors };
    this.water = null;
  }

  /** 0 inside the flat stadium area, growing outwards (1 = on the edge of the flat area). */
  flatRatio(x, z) {
    return Math.sqrt((x / this.flat.a) ** 2 + (z / this.flat.b) ** 2);
  }

  heightAt(x, z) {
    const H = this.hills;
    const s = H.scale;
    let n = DIAGONAL.weight * Math.sin((x + z) * s * DIAGONAL.frequency);
    for (const [fx, fz, px, pz, w] of WAVES) n += w * Math.sin(x * s * fx + px) * Math.sin(z * s * fz + pz);
    let h = ((n / WEIGHT) * 0.5 + 0.5) * H.amplitude * smoothstep(H.from, H.full, this.flatRatio(x, z));
    const L = this.lake;
    if (L) {
      const d = ((x - L.x) / L.rx) ** 2 + ((z - L.z) / L.rz) ** 2;
      if (d < L.shore[1]) h = lerp(-L.depth, h, smoothstep(L.shore[0], L.shore[1], d));
    }
    return h;
  }

  /** Adds the ground mesh (and the lake) to the world. */
  build(world) {
    const geo = new THREE.PlaneGeometry(W.groundSize, W.groundSize, W.groundSegments, W.groundSegments).rotateX(-Math.PI / 2).toNonIndexed();
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setY(i, this.heightAt(pos.getX(i), pos.getZ(i)));
    const C = this.colors;
    const low = new THREE.Color(C.low);
    const high = new THREE.Color(C.high);
    const cols = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i += 3) {
      const y = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3;
      const inside = [0, 1, 2].every((k) => this.flatRatio(pos.getX(i + k), pos.getZ(i + k)) <= 1);
      if (inside) color.set(C.floor);
      else if (y < -FLAT_EPSILON) color.set(C.bed);
      else color.copy(low).lerp(high, Math.min(1, y / this.hills.amplitude) + world.r(-0.06, 0.06));
      for (let k = 0; k < 3; k++) cols.set([color.r, color.g, color.b], (i + k) * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    geo.computeVertexNormals();
    const ground = new THREE.Mesh(geo, flat('#ffffff', { vertexColors: true }));
    ground.renderOrder = DRAW_ORDER.ground; // under the grass, which is painted over it (see World.buildPitch)
    world.add(ground);

    const L = this.lake;
    if (!L) return;
    const tex = pixelTexture(16, 16, (ctx, w, h, rnd) => {
      ctx.fillStyle = P.water;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = P.waterLight;
      for (let i = 0; i < 7; i++) ctx.fillRect(Math.floor(rnd() * w), Math.floor(rnd() * h), 3, 1);
    }, { repeat: [10, 5], seed: 3 });
    const size = Math.sqrt(L.shore[1]); // the ground dips below the water inside this × the lake ellipse
    this.water = new THREE.Mesh(
      new THREE.CircleGeometry(1, 40).scale(L.rx * size, L.rz * size, 1).rotateX(-Math.PI / 2),
      flat('#ffffff', { map: tex }),
    );
    this.water.position.set(L.x, L.level, L.z);
    world.add(this.water);
  }

  update(time) {
    if (this.water) this.water.material.map.offset.x = (time * this.lake.flow) % 1;
  }
}
