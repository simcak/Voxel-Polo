import * as THREE from 'three';
import { CONFIG } from '../../config.js';
import { flat, pixelTexture, toon } from '../../render/materials.js';
import { instanced } from '../geometry.js';

const P = CONFIG.palette;
// Unit shapes of the city parts: 1 wide, 1 high, 1 deep, standing on y = 0 (see landmarks.js).
const SHAPES = {
  box: () => new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0),
  cylinder: () => new THREE.CylinderGeometry(0.5, 0.5, 1, 12).translate(0, 0.5, 0),
  octagon: () => new THREE.CylinderGeometry(0.5, 0.5, 1, 8).translate(0, 0.5, 0),
  cone: () => new THREE.ConeGeometry(0.5, 1, 12).translate(0, 0.5, 0),
  spire: () => new THREE.ConeGeometry(0.5, 1, 8).translate(0, 0.5, 0),
  pyramid: () => new THREE.ConeGeometry(Math.SQRT1_2, 1, 4).rotateY(Math.PI / 4).translate(0, 0.5, 0),
  prism: () => {
    const shape = new THREE.Shape().moveTo(-0.5, 0).lineTo(0.5, 0).lineTo(0, 1).lineTo(-0.5, 0);
    return new THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false }).translate(0, 0, -0.5);
  },
  dome: () => new THREE.SphereGeometry(0.5, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 2, 1),
};
const TREE = { trunk: [0.45, 3], crown: 3.2, crownLift: 4.2, squash: 0.85 };
const WATER = { texture: 16, repeat: 40, overlap: 1.02 };  // pixels of the water tile, metres per tile along a river

/**
 * Draws the city of a plan (plan.js): every part as an instance of its shape (one mesh per shape), the trees and
 * the rivers and moats as flowing water at their level.
 */
export class City {
  constructor(world, plan, water) {
    const byKind = {};
    for (const part of plan.parts) (byKind[part.kind] ??= []).push(part);
    const material = toon('#ffffff');
    for (const [kind, items] of Object.entries(byKind)) world.add(instanced(SHAPES[kind](), material, items));
    this.buildTrees(world, plan.trees);
    this.water = this.buildWater(world, plan.waters, water.level);
    this.flow = water.flow;
  }

  buildTrees(world, trees) {
    const trunks = trees.map((t) => ({ p: new THREE.Vector3(t.x, t.y, t.z), s: [TREE.trunk[0] * t.s, TREE.trunk[1] * t.s, TREE.trunk[0] * t.s], c: P.trunk }));
    const crowns = trees.map((t) => ({ p: new THREE.Vector3(t.x, t.y + TREE.crownLift * t.s, t.z), s: [t.s, t.s * TREE.squash, t.s], c: t.c }));
    world.add(
      instanced(SHAPES.cylinder(), toon('#ffffff'), trunks),
      instanced(new THREE.IcosahedronGeometry(TREE.crown, 0), toon('#ffffff'), crowns),
    );
  }

  /** A band of water along every river and moat, at the water level (the ground is cut away under it). */
  buildWater(world, waters, level) {
    const tex = pixelTexture(WATER.texture, WATER.texture, (ctx, w, h, rnd) => {
      ctx.fillStyle = P.water;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = P.waterLight;
      for (let i = 0; i < 7; i++) ctx.fillRect(Math.floor(rnd() * w), Math.floor(rnd() * h), 3, 1);
    }, { seed: 9 });
    const material = flat('#ffffff', { map: tex });
    for (const river of waters) world.add(new THREE.Mesh(ribbon(river, level), material));
    return material;
  }

  update(time) {
    this.water.map.offset.x = (time * this.flow) % 1;
  }
}

/** A flat strip `width` wide along a polyline (closed: a loop), with the texture running along it. */
function ribbon({ width, points, closed }, y) {
  const n = points.length;
  const pos = [];
  const uv = [];
  const index = [];
  let along = 0;
  for (let i = 0; i < n + (closed ? 1 : 0); i++) {
    const k = i % n;
    const prev = points[closed ? (k - 1 + n) % n : Math.max(0, k - 1)];
    const next = points[closed ? (k + 1) % n : Math.min(n - 1, k + 1)];
    const dx = next[0] - prev[0];
    const dz = next[1] - prev[1];
    const len = Math.hypot(dx, dz) || 1;
    const half = (width / 2) * WATER.overlap;
    const [nx, nz] = [-dz / len, dx / len];
    if (i > 0) along += Math.hypot(points[k][0] - points[(i - 1) % n][0], points[k][1] - points[(i - 1) % n][1]);
    pos.push(points[k][0] + nx * half, y, points[k][1] + nz * half, points[k][0] - nx * half, y, points[k][1] - nz * half);
    uv.push(along / WATER.repeat, 0, along / WATER.repeat, width / WATER.repeat);
    if (i > 0) {
      const a = (i - 1) * 2;
      index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}
