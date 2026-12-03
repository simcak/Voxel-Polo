import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { flat, pixelTexture } from '../render/materials.js';
import { DRAW_ORDER } from '../render/Renderer.js';
import { TerrainShape } from './terrainShape.js';

const W = CONFIG.world;
const P = CONFIG.palette;
const FLAT_EPSILON = 0.05;       // ground lower than this under the floor is lake bed
const color = new THREE.Color();
const shade = new THREE.Color();

/**
 * The ground of an arena as a mesh (the heights come from TerrainShape): flat around the stadium, rolling hills
 * further out and an optional lake. cfg (CONFIG.arenas.*.terrain) as in TerrainShape, plus optional
 * colors: { floor, low, high, bed }, size and segments (the square of ground, else CONFIG.world), and smooth:
 * a big ground shares its vertices (colours blend between faces) to stay light.
 */
export class Terrain extends TerrainShape {
  constructor(cfg, scale, options) {
    super(cfg, scale, options);
    this.cfg = cfg;
    this.colors = { floor: P.grass, low: P.grass, high: P.grassHigh, bed: P.shore, ...cfg.colors };
    this.lakeMesh = null;
  }

  /** The colour of the ground at a point of height y: the floor of the flat area (`inside`), lake bed or hills. */
  colorAt(x, z, y, out, inside, world) {
    const C = this.colors;
    if (inside) return out.set(C.floor);
    if (y < -FLAT_EPSILON) return out.set(C.bed);
    return out.set(C.low).lerp(shade.set(C.high), Math.min(1, y / this.hills.amplitude) + world.r(-0.06, 0.06));
  }

  /** Adds the ground mesh (and the lake) to the world. `colorAt(x, z, y, out, inside)` may paint it instead. */
  build(world, colorAt = (x, z, y, out, inside) => this.colorAt(x, z, y, out, inside, world)) {
    const size = this.cfg.size ?? W.groundSize;
    const segments = this.cfg.segments ?? W.groundSegments;
    world.add(this.mesh(new THREE.PlaneGeometry(size, size, segments, segments).rotateX(-Math.PI / 2), colorAt));
    const lake = this.buildLake();
    if (lake) world.add(lake);
  }

  /**
   * The ground over a flat grid `plane` (x, z at y = 0), raised to the heights of the land and painted by `colorAt`.
   * A `smooth` ground keeps the grid's shared vertices (colours blend between faces), else every face gets one colour.
   */
  mesh(plane, colorAt, material = flat('#ffffff', { vertexColors: true })) {
    const geo = this.cfg.smooth ? plane : plane.toNonIndexed();
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setY(i, this.heightAt(pos.getX(i), pos.getZ(i)));
    const cols = new Float32Array(pos.count * 3);
    const step = this.cfg.smooth ? 1 : 3; // one colour per vertex, or per face
    for (let i = 0; i < pos.count; i += step) {
      let x = 0;
      let y = 0;
      let z = 0;
      for (let k = 0; k < step; k++) {
        x += pos.getX(i + k) / step;
        y += pos.getY(i + k) / step;
        z += pos.getZ(i + k) / step;
      }
      const inside = [...Array(step).keys()].every((k) => this.flatRatio(pos.getX(i + k), pos.getZ(i + k)) <= 1);
      colorAt(x, z, y, color, inside);
      for (let k = 0; k < step; k++) cols.set([color.r, color.g, color.b], (i + k) * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    geo.computeVertexNormals();
    const ground = new THREE.Mesh(geo, material);
    ground.renderOrder = DRAW_ORDER.ground; // under the grass, which is painted over it (see World.buildPitch)
    return ground;
  }

  /** The lake's water (null without a lake). */
  buildLake() {
    const L = this.lake;
    if (!L) return null;
    const tex = pixelTexture(16, 16, (ctx, w, h, rnd) => {
      ctx.fillStyle = P.water;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = P.waterLight;
      for (let i = 0; i < 7; i++) ctx.fillRect(Math.floor(rnd() * w), Math.floor(rnd() * h), 3, 1);
    }, { repeat: [10, 5], seed: 3 });
    const extent = Math.sqrt(L.shore[1]); // the ground dips below the water inside this × the lake ellipse
    this.lakeMesh = new THREE.Mesh(
      new THREE.CircleGeometry(1, 40).scale(L.rx * extent, L.rz * extent, 1).rotateX(-Math.PI / 2),
      flat('#ffffff', { map: tex }),
    );
    this.lakeMesh.position.set(L.x, L.level, L.z);
    return this.lakeMesh;
  }

  update(time) {
    if (this.lakeMesh) this.lakeMesh.material.map.offset.x = (time * this.lake.flow) % 1;
  }
}
