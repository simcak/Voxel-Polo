import * as THREE from 'three';
import { CONFIG } from '../../config.js';
import { flat, pixelTexture, toon } from '../../render/materials.js';
import { archPanel, instanced } from '../geometry.js';
import { ARCH } from './plan.js';
import { hash, windowsOf } from './facades.js';
import { CityDetail } from './CityDetail.js';
import { Sight } from './Sight.js';
import { arenaShell } from '../arenas/shells.js';

const P = CONFIG.palette;
const DL = CONFIG.daylight;
const HD = CONFIG.detail.house;
// Unit shapes of the city parts: 1 wide, 1 high, 1 deep, standing on y = 0 (see landmarks/index.js).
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
  arch: () => archPanel(1, 1, ARCH.open, 0, ARCH.top, 1),
  vault: () => new THREE.CylinderGeometry(0.5, 0.5, 1, 12, 1, false, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2).scale(1, 2, 1),
};
// Trees (metres, × the size of each tree): trunk [radius, height]; a crown and how high it sits.
const TREES = {
  round: { trunk: [0.45, 3], size: 3.2, crown: () => new THREE.IcosahedronGeometry(TREES.round.size, 0), lift: 4.2, squash: 0.85 },
  umbrella: { trunk: [0.4, 7], crown: () => new THREE.CylinderGeometry(4.2, 3.2, 1.6, 8), lift: 7.6, squash: 1 },  // stone pine
  cypress: { trunk: [0.3, 1.2], crown: () => new THREE.ConeGeometry(1.2, 11, 6).translate(0, 5.5, 0), lift: 0.8, squash: 1 },
};
const WATER = { texture: 16, repeat: 40, overlap: 1.02 };  // pixels of the water tile, metres per tile along a river
const WINDOW_GLOW = { lift: 0.05, offset: [-1, -4] };      // lit windows float this far off the wall (+ polygon offset)

/**
 * `items` sorted so the ones nearest the middle of the arena come first, with how near each one's edge gets
 * (`at(item)`: its position, `size(item)`: how far it reaches from there).
 */
function nearFirst(items, at, size) {
  const list = items.map((item) => ({ item, near: Math.hypot(at(item).x, at(item).z) - size(item) }));
  list.sort((a, b) => a.near - b.near);
  return { items: list.map((e) => e.item), near: Float32Array.from(list, (e) => e.near) };
}

/** How many of the sorted `near` are closer than `reach`. */
function countWithin(near, reach) {
  let lo = 0;
  let hi = near.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (near[mid] < reach) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** How high a tree of size 1 reaches and how far it spreads from its trunk: its trunk and the corners of its crown. */
function treeSize(T) {
  const crown = T.crown().attributes.position;
  let top = T.trunk[1];
  let reach = T.trunk[0];
  for (let i = 0; i < crown.count; i++) {
    top = Math.max(top, T.lift + crown.getY(i) * T.squash);
    reach = Math.max(reach, Math.hypot(crown.getX(i), crown.getZ(i)));
  }
  return { top, reach };
}

/**
 * Draws the city of a plan (plan.js): every part as an instance of its shape (one mesh per shape), the trees (one
 * mesh per kind of tree), the rivers and moats as flowing water at their level, the windows that light up at night,
 * and in free flight the details near the camera (CityDetail). All of it, and the `ground` (cityGround), goes into
 * world.outside, which is left out while the arena's walls hide it from the camera (Sight). cfg: CONFIG.arenas.*.
 */
export class City {
  constructor(world, plan, cfg, ground) {
    const water = cfg.terrain.water;
    this.thinned = [];            // [{ mesh, near }]: meshes whose instances are drawn only as far as the fog reaches
    const byKind = {};
    for (const part of plan.parts) (byKind[part.kind] ??= []).push(part);
    const material = toon('#ffffff');
    for (const [kind, items] of Object.entries(byKind)) {
      world.addOutside(this.thin(SHAPES[kind](), material, items, (it) => it.p, (it) => Math.hypot(it.s[0], it.s[2]) / 2));
    }
    this.buildTrees(world, plan.trees);
    this.water = this.buildWater(world, plan.waters, water.level);
    this.flow = water.flow;
    this.windows = this.buildWindows(world, plan.houses);
    this.detail = new CityDetail(world, plan, TREES.round, cfg.colors.wall);
    this.outside = world.outside;
    this.ground = ground;
    this.sight = this.buildSight(arenaShell(cfg, world.pitch.bounds, world.pitch.scale), plan);
  }

  /**
   * An instanced mesh of `items` nearest the arena first, so `update` can draw only those within the fog (the ones
   * beyond it are the colour of the fog anyway): a slow computer draws much less of a big city.
   */
  thin(geometry, material, items, at, size) {
    const sorted = nearFirst(items, at, size);
    const mesh = instanced(geometry, material, sorted.items);
    mesh.computeBoundingSphere(); // round all of them: three.js would measure it once, with however many are drawn then
    this.thinned.push({ mesh, near: sorted.near });
    return mesh;
  }

  /** What the arena's walls must hide: every part, every tree and the ground of both meshes. */
  buildSight(shell, plan) {
    const sight = new Sight(shell);
    for (const { p, s } of plan.parts) sight.add(p.x, p.z, p.y + s[1], Math.hypot(s[0], s[2]) / 2);
    const size = Object.fromEntries(Object.entries(TREES).map(([shape, T]) => [shape, treeSize(T)]));
    for (const t of plan.trees) {
      const { top, reach } = size[t.shape ?? 'round'];
      sight.add(t.x, t.z, t.y + top * t.s, reach * t.s);
    }
    for (const mesh of [this.ground.full, this.ground.light]) {
      const pos = mesh.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) sight.add(pos.getX(i), pos.getZ(i), pos.getY(i), 0);
    }
    return sight;
  }

  buildTrees(world, trees) {
    const size = Object.fromEntries(Object.entries(TREES).map(([shape, T]) => [shape, treeSize(T)]));
    const byShape = {};
    for (const t of trees) (byShape[t.shape ?? 'round'] ??= []).push(t);
    const material = toon('#ffffff');
    for (const [shape, list] of Object.entries(byShape)) {
      const T = TREES[shape];
      const trunks = list.map((t) => ({ p: new THREE.Vector3(t.x, t.y, t.z), s: [T.trunk[0] * t.s, T.trunk[1] * t.s, T.trunk[0] * t.s], c: P.trunk }));
      const crowns = list.map((t) => ({ p: new THREE.Vector3(t.x, t.y + T.lift * t.s, t.z), s: [t.s, t.s * T.squash, t.s], c: t.c }));
      const reach = (it) => it.s[0] * size[shape].reach;
      world.addOutside(this.thin(SHAPES.cylinder(), material, trunks, (it) => it.p, reach), this.thin(T.crown(), material, crowns, (it) => it.p, reach));
    }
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
    for (const river of waters) world.addOutside(new THREE.Mesh(ribbon(river, level), material));
    return material;
  }

  /** Every house's windows as small glowing panes, `daylight.windows.share` of them lit, shown only at night. */
  buildWindows(world, houses) {
    const items = [];
    houses.forEach((house, i) => {
      for (const w of windowsOf(house)) {
        if (hash(i, w.side, w.row, w.column) > DL.windows.share) continue;
        const p = new THREE.Vector3(w.x + Math.sin(w.yaw) * WINDOW_GLOW.lift, w.y, w.z + Math.cos(w.yaw) * WINDOW_GLOW.lift);
        items.push({ p, yaw: w.yaw, s: [HD.window[0], HD.window[1], 1] });
      }
    });
    const material = new THREE.MeshBasicMaterial({
      color: DL.windows.color, transparent: true, opacity: 0, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: WINDOW_GLOW.offset[0], polygonOffsetUnits: WINDOW_GLOW.offset[1],
    });
    const mesh = this.thin(new THREE.PlaneGeometry(1, 1), material, items, (it) => it.p, () => 0);
    mesh.visible = false;
    world.addOutside(mesh);
    return mesh;
  }

  /**
   * `view`: { camera, detail, roam, reach }. In free flight (`roam`) all the land is drawn, the whole ground, and the
   * details are built within `detail` metres of the camera (0: none): chimneys and battlements rise over what Sight
   * knows. A match and the menu draw the light ground, no details and only what stands within `reach` metres (the
   * fog) of the camera, and none of it while the walls hide it.
   */
  update(time, night, view) {
    this.water.map.offset.x = (time * this.flow) % 1;
    this.windows.visible = night > 0;
    this.windows.material.opacity = night;
    if (!view) return;
    const { camera, roam } = view;
    this.outside.visible = roam || !this.sight.hides(camera.position);
    const reach = roam ? Infinity : view.reach + Math.hypot(camera.position.x, camera.position.z);
    for (const t of this.thinned) t.mesh.count = countWithin(t.near, reach);
    this.ground.full.visible = roam;
    this.ground.light.visible = !roam;
    if (roam && view.detail > 0) this.detail.update(camera, view.detail);
    else this.detail.clearAll();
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
