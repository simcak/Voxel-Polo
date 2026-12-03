import * as THREE from 'three';
import { CONFIG } from '../../config.js';
import { toon } from '../../render/materials.js';
import { instanced } from '../geometry.js';
import { houseDetails, treeDetails, wallDetails } from './details.js';

const D = CONFIG.detail;
const BOX = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
const CROWN = new THREE.IcosahedronGeometry(1, 0);

/**
 * The details of a city near the camera (level of detail). The houses, wall tops and trees of the plan are sorted into
 * square chunks; a chunk's details are built (within a time budget per frame) once the camera comes within `radius`,
 * and thrown away beyond `radius × hysteresis`. Physics never sees them: the plan stays what it is.
 */
export class CityDetail {
  /** `crown`: { size, lift } of a round tree's crown (× the tree's size); `wallColor`: of the town walls. */
  constructor(world, plan, crown, wallColor) {
    this.world = world;
    this.crown = crown;
    this.wallColor = wallColor;
    this.chunks = new Map(); // key → { x, z, houses, walls, trees, meshes }
    const chunk = (x, z) => {
      const i = Math.floor(x / D.chunk);
      const j = Math.floor(z / D.chunk);
      const key = `${i},${j}`;
      if (!this.chunks.has(key)) this.chunks.set(key, { key, x: (i + 0.5) * D.chunk, z: (j + 0.5) * D.chunk, houses: [], walls: [], trees: [], meshes: null });
      return this.chunks.get(key);
    };
    plan.houses.forEach((h, i) => chunk(h.x, h.z).houses.push([h, i]));
    for (const w of plan.wallTops) chunk(w.x, w.z).walls.push(w);
    plan.trees.forEach((t, i) => chunk(t.x, t.z).trees.push([t, i]));
    this.material = toon('#ffffff');
    this.built = 0;
    this.live = 0;            // chunks built now
  }

  /** Builds the chunks within `radius` of the camera (nearest first, within the budget), drops the far ones. */
  update(camera, radius) {
    const { x, z } = camera.position;
    const drop = radius * D.hysteresis;
    const wanted = [];
    for (const c of this.chunks.values()) {
      const d = Math.hypot(c.x - x, c.z - z);
      if (c.meshes && d > drop) this.clear(c);
      else if (!c.meshes && d < radius) wanted.push([d, c]);
    }
    if (!wanted.length) return;
    wanted.sort((a, b) => a[0] - b[0]);
    const start = performance.now();
    for (const [, c] of wanted) {
      this.build(c);
      if (performance.now() - start > D.budget) break;
    }
  }

  build(c) {
    const boxes = [];
    for (const [house, index] of c.houses) houseDetails(house, index, boxes);
    for (const w of c.walls) wallDetails(w, boxes, this.wallColor);
    const crowns = [];
    for (const [tree, index] of c.trees) treeDetails(tree, index, crowns, this.crown);
    c.meshes = [];
    if (boxes.length) c.meshes.push(instanced(BOX, this.material, boxes));
    if (crowns.length) c.meshes.push(instanced(CROWN, this.material, crowns));
    for (const m of c.meshes) {
      m.receiveShadow = true; // like the rest of the city (World): the same shader, so nothing compiles in flight
      this.world.addOutside(m);
    }
    this.built++;
    this.live++;
  }

  clear(c) {
    for (const m of c.meshes) {
      m.removeFromParent();
      m.dispose();
    }
    c.meshes = null;
    this.live--;
  }

  /** Drops every chunk (the detail level went down to the base, or a match began). */
  clearAll() {
    if (!this.live) return;
    for (const c of this.chunks.values()) if (c.meshes) this.clear(c);
  }
}
