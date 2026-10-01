import * as THREE from 'three';
import { CONFIG } from '../../config.js';
import { DEG, TAU, seededRandom } from '../../core/math.js';
import { ellipsePoint, ellipseStations } from '../geometry.js';
import { SolidGrid } from '../solids.js';
import { TerrainShape } from '../terrainShape.js';
import { arenaShell } from '../arenas/shells.js';
import { buildLandmark, tower } from './landmarks/index.js';

// Model details of a generated city (metres); the sizes that shape it live in CONFIG.arenas.*.
const SINK = 1.5;                       // walls and houses reach this far into the ground, so slopes leave no gaps
const WALL_STEP = 4;                    // wall segments per tower
const MOAT_POINTS = 72;                 // corners of a moat
const MOAT_BRIDGE = { width: 7, height: 1.2, reach: 8 };
const PARAPET = 2.2;                    // height of a house attic
const PINNACLE = [0.8, 1.3];
const LANDMARK_NEAR = 30;               // no generic gate tower this close to a landmark (the Florian Gate)
const CONE_SOLID = 0.3;                 // cones, spires and domes are solid as a thinner cylinder: this × their width
const BLOCK_REACH = 1.2;                // blocks are built while their middle lies within this × the district ellipse
const AQUEDUCT_CHANNEL = 0.18;          // the water channel on top of an aqueduct: this share of its height
/** The proportions of the 'arch' shape (a wall 1 × 1 × 1): the opening's width and the top of its round head. */
export const ARCH = { open: 0.62, top: 0.8 };
const cache = new Map();

/**
 * A city as plain data, built the same way on every page and on the LAN server (seeded, no rendering): the ground
 * (a TerrainShape with the rivers and moats cut in, kept flat round the arena), every part of every building in world
 * metres, the solid ones in a grid for collisions, the houses as records (for their details and lit windows), the
 * trees, the water and the names on the map. City metres (+x east, +z south) become world metres through
 * `roam.origin`. The arena stands at (0, 0); at pitch `scale` its square is kept free of houses, and landmarks that
 * would stand in it move out to its edge.
 *
 * A part: { kind, p (bottom centre), s: [width, height, depth], yaw, c, solid }, kinds as in landmarks/index.js.
 * A house: { x, y, z, ground, w, d, h, yaw, along, style, roof, wall } (y the foot of its walls, which reach into the
 * ground, h their height; `along` the axis its street front runs along).
 */
export function cityPlan(cfg, scale = 1) {
  if (!cache.has(cfg)) cache.set(cfg, new Map());
  const plans = cache.get(cfg);
  if (!plans.has(scale)) plans.set(scale, new CityPlan(cfg, scale).build());
  return plans.get(scale);
}

class CityPlan {
  constructor(cfg, scale) {
    this.cfg = cfg;
    this.C = cfg.colors;
    this.city = cfg.city;
    this.origin = cfg.roam.origin;
    this.rnd = seededRandom(cfg.city.seed);
    const bounds = { a: CONFIG.pitch.bounds.a * scale, b: CONFIG.pitch.bounds.b * scale };
    this.plaza = arenaShell(cfg, bounds, scale).plaza;
    this.parts = [];
    this.houses = [];
    this.wallTops = [];       // the tops of the town walls { x, y, z, length, thickness, yaw } (battlements in the details)
    this.trees = [];
    this.waters = [];         // { width, points, closed } in world metres
    this.labels = [];         // { name, x, z }
    this.keepOut = [];        // circles { x, z, r } no house may touch (landmarks, gates)
  }

  r(a = 0, b = 1) {
    return a + this.rnd() * (b - a);
  }

  /** City metres to world metres. */
  wx(x) {
    return x + this.origin[0];
  }

  wz(z) {
    return z + this.origin[1];
  }

  /** On the arena's paved square. */
  onPlaza(x, z, margin = 0) {
    return (x / (this.plaza.a + margin)) ** 2 + (z / (this.plaza.b + margin)) ** 2 < 1;
  }

  build() {
    const { cfg } = this;
    for (const river of cfg.rivers ?? []) this.waters.push({ width: river.width, points: river.points.map(([x, z]) => [this.wx(x), this.wz(z)]), closed: false });
    this.districts = this.city.districts.map((d) => ({ ...d, x: this.wx(d.center[0]), z: this.wz(d.center[1]) }));
    for (const d of this.districts) {
      const W = d.walls && this.city.walls[d.walls];
      if (W?.moat) this.waters.push({ width: W.moat.width, points: this.ring(d, W.moat.offset, MOAT_POINTS), closed: true });
    }
    this.terrainOptions = { origin: this.origin, rivers: this.waters, clear: { ...this.plaza, fade: cfg.roam.plazaFade ?? 0 } };
    this.shape = new TerrainShape(cfg.terrain, 1, this.terrainOptions);
    for (const [id, L] of Object.entries(cfg.landmarks)) this.landmark(id, L);
    for (const A of cfg.aqueducts ?? []) this.aqueduct(A);
    for (const d of this.districts) {
      if (d.walls) this.walls(d, this.city.walls[d.walls]);
      if (d.houses) this.housesOf(d, this.city.houses[d.houses], d.houses);
      if (d.name) this.labels.push({ name: d.name, x: d.x, z: d.z });
    }
    this.countryside();
    return {
      shape: this.shape,
      terrainOptions: this.terrainOptions,
      parts: this.parts,
      houses: this.houses,
      wallTops: this.wallTops,
      trees: this.trees,
      waters: this.waters,
      labels: this.labels,
      districts: this.districts,
      plaza: this.plaza,
      grid: this.solidGrid(),
    };
  }

  /** Points of the ellipse of district `d`, `offset` metres further out. */
  ring(d, offset, count) {
    return ellipseStations(d.a + offset, d.b + offset, count).map((t) => {
      const p = ellipsePoint(d.a + offset, d.b + offset, t);
      return [d.x + p.x, d.z + p.z];
    });
  }

  /** Adds a part in world metres. `mark`: what it belongs to on the map ('landmark', 'wall'), if anything. */
  add(kind, x, y, z, s, c, { yaw = 0, solid = true, mark = null } = {}) {
    this.parts.push({ kind, p: new THREE.Vector3(x, y, z), s, yaw, c, solid, mark });
  }

  /**
   * A landmark from landmarks/, turned by its yaw, on the ground under it (a bridge on the water). One that would
   * stand on the arena's square moves straight out from the arena until it clears the square.
   */
  landmark(id, L) {
    const yaw = ((L.yaw ?? 0) * Math.PI) / 180;
    const cos = Math.cos(yaw);
    const sin = Math.sin(yaw);
    let x0 = this.wx(L.at[0]);
    let z0 = this.wz(L.at[1]);
    const footprint = buildLandmark({ ...L, bridge: this.cfg.bridge }, this.C, () => {});
    const radius = Math.hypot(...footprint) / 2;
    if (footprint[0] > 0 && this.onPlaza(x0, z0, radius)) {
      const k = 1 / Math.sqrt((x0 / (this.plaza.a + radius)) ** 2 + (z0 / (this.plaza.b + radius)) ** 2);
      x0 *= k;
      z0 *= k;
    }
    const y0 = L.kind === 'bridge' || L.onWater ? 0 : this.shape.heightAt(x0, z0);
    const [w, d] = buildLandmark({ ...L, bridge: this.cfg.bridge }, this.C, (kind, [x, y, z], s, c, opts = {}) => {
      this.add(kind, x0 + x * cos + z * sin, y0 + y, z0 - x * sin + z * cos, s, c, { ...opts, yaw: yaw + (opts.yaw ?? 0), mark: 'landmark' });
    });
    if (w > 0) this.keepOut.push({ x: x0, z: z0, r: Math.hypot(w, d) / 2 + this.city.clearance });
    this.labels.push({ id, name: L.name, x: x0, z: z0 });
  }

  /**
   * An aqueduct: a row of arches along its points (city metres), `height` metres over the ground at each arch, carrying
   * a channel on top. Houses keep clear of it.
   */
  aqueduct(A) {
    const pts = A.points.map(([x, z]) => [this.wx(x), this.wz(z)]);
    for (let i = 0; i + 1 < pts.length; i++) {
      const [ax, az] = pts[i];
      const [bx, bz] = pts[i + 1];
      const len = Math.hypot(bx - ax, bz - az);
      const count = Math.max(1, Math.round(len / A.span));
      const step = len / count;
      const yaw = Math.atan2(bx - ax, bz - az) + Math.PI / 2; // the arches face across the line
      for (let k = 0; k < count; k++) {
        const t = (k + 0.5) / count;
        const x = ax + (bx - ax) * t;
        const z = az + (bz - az) * t;
        if (this.onPlaza(x, z) || this.shape.waterAt(x, z)) continue;
        const y = this.shape.heightAt(x, z) - SINK;
        const h = A.height + SINK;
        this.add('arch', x, y, z, [step, h, A.width], this.C[A.color], { yaw, mark: 'wall' });
        this.add('box', x, y + h, z, [step, A.height * AQUEDUCT_CHANNEL, A.width], this.C[A.channel], { yaw });
        this.keepOut.push({ x, z, r: Math.max(step, A.width) / 2 + this.city.clearance });
      }
    }
    if (A.name) this.labels.push({ name: A.name, x: this.wx(A.label[0]), z: this.wz(A.label[1]) });
  }

  /** A town wall round district `d`: segments along its ellipse, towers, gates, a low outer wall. */
  walls(d, W) {
    const gates = this.gates(d, W);
    this.wallRing(d, 0, W.height, W.thickness, gates, W.towers * WALL_STEP, W);
    if (W.outer) this.wallRing(d, W.outer.offset, W.outer.height, W.thickness * 0.6, gates, W.towers * WALL_STEP, null);
    const G = this.city.gate;
    for (const g of gates) {
      const landmark = this.labels.some((l) => Math.hypot(l.x - g.x, l.z - g.z) < LANDMARK_NEAR);
      const y = this.shape.heightAt(g.x, g.z);
      if (!landmark) tower((kind, [x, yy, z], s, c, opts = {}) => this.add(kind, g.x + x, y + yy - SINK, g.z + z, s, c, opts), this.C, [0, 0], G.size[0], G.size[1] + SINK, 'pyramid');
      this.keepOut.push({ x: g.x, z: g.z, r: G.width });
      if (W.moat) {
        // A bridge over the moat, straight out from the gate.
        const out = new THREE.Vector2(g.x - d.x, g.z - d.z).normalize();
        const from = W.thickness;
        const to = W.moat.offset + W.moat.width / 2 + MOAT_BRIDGE.reach;
        const mid = (from + to) / 2;
        this.add('box', g.x + out.x * mid, MOAT_BRIDGE.height - 0.8, g.z + out.y * mid, [MOAT_BRIDGE.width, 0.8, to - from], this.C.wood, { yaw: Math.atan2(out.x, out.y) });
      }
    }
  }

  /** Where the street lines named in W.gates cross the wall of district `d`. */
  gates(d, W) {
    const out = [];
    const G = d.grid;
    if (!W.gates || !G) return out;
    for (const i of W.gates.x ?? []) {
      const x = this.wx(G.origin[0] + i * G.pitch[0]);
      const k = 1 - ((x - d.x) / d.a) ** 2;
      if (k > 0) for (const s of [-1, 1]) out.push({ x, z: d.z + s * d.b * Math.sqrt(k) });
    }
    for (const i of W.gates.z ?? []) {
      const z = this.wz(G.origin[1] + i * G.pitch[1]);
      const k = 1 - ((z - d.z) / d.b) ** 2;
      if (k > 0) for (const s of [-1, 1]) out.push({ x: d.x + s * d.a * Math.sqrt(k), z });
    }
    return out;
  }

  wallRing(d, offset, height, thickness, gates, count, W) {
    const pts = this.ring(d, offset, count);
    const gap = this.city.gate.width / 2 + thickness;
    pts.forEach(([ax, az], k) => {
      const [bx, bz] = pts[(k + 1) % pts.length];
      const mx = (ax + bx) / 2;
      const mz = (az + bz) / 2;
      const len = Math.hypot(bx - ax, bz - az) + thickness * 0.5;
      const y = Math.min(this.shape.heightAt(ax, az), this.shape.heightAt(bx, bz)) - SINK;
      const top = this.shape.heightAt(mx, mz) + height;
      const nearGate = gates.some((g) => Math.hypot(g.x - mx, g.z - mz) < gap + len / 2);
      if (!nearGate) {
        this.add('box', mx, y, mz, [thickness, top - y, len], this.C.wall, { yaw: Math.atan2(bx - ax, bz - az), mark: 'wall' });
        this.wallTops.push({ x: mx, y: top, z: mz, length: len, thickness, yaw: Math.atan2(bx - ax, bz - az) });
      }
      if (!W || k % WALL_STEP !== WALL_STEP / 2 || nearGate) return;
      const [size, th] = W.tower;
      const ty = this.shape.heightAt(ax, az);
      if ((k / WALL_STEP) % 2 < 1) {
        this.add('box', ax, ty - SINK, az, [size, th * 0.78 + SINK, size], this.C.brick, { yaw: Math.atan2(bx - ax, bz - az) });
        this.add('pyramid', ax, ty + th * 0.78, az, [size * 1.1, th * 0.3, size * 1.1], this.C.roof[1], { yaw: Math.atan2(bx - ax, bz - az) });
      } else {
        this.add('cylinder', ax, ty - SINK, az, [size, th * 0.8 + SINK, size], this.C.brick);
        this.add('cone', ax, ty + th * 0.8, az, [size * 1.15, th * 0.35, size * 1.15], this.C.roof[2]);
      }
    });
  }

  /**
   * Houses along the edges of every block of the district's street grid. The grid may be turned by `grid.yaw`
   * (degrees) round the middle of the district: the blocks are laid out in grid space (u across, v along) and turned
   * into the world.
   */
  housesOf(d, H, style) {
    const G = d.grid;
    const yaw = (G.yaw ?? 0) * DEG;
    const cos = Math.cos(yaw);
    const sin = Math.sin(yaw);
    const frame = {
      yaw,
      toWorld: (u, v) => [d.x + u * cos + v * sin, d.z - u * sin + v * cos],
    };
    const dx = this.wx(G.origin[0]) - d.x;
    const dz = this.wz(G.origin[1]) - d.z;
    const origin = [dx * cos - dz * sin, dx * sin + dz * cos];
    const reach = yaw ? Math.max(d.a, d.b) : null;
    const lines = (axis, half) => {
      const o = origin[axis];
      const p = G.pitch[axis];
      const out = [];
      for (let k = Math.floor((-half - o) / p); k <= Math.ceil((half - o) / p); k++) out.push(o + k * p);
      return out;
    };
    const us = lines(0, reach ?? d.a);
    const vs = lines(1, reach ?? d.b);
    const inset = d.walls ? this.city.walls[d.walls].thickness * 2 : 0;
    const e = { x: d.x, z: d.z, a: d.a - inset, b: d.b - inset };
    const half = G.street / 2;
    for (let i = 0; i + 1 < us.length; i++) {
      for (let j = 0; j + 1 < vs.length; j++) {
        const [u0, u1, v0, v1] = [us[i] + half, us[i + 1] - half, vs[j] + half, vs[j + 1] - half];
        const [mx, mz] = frame.toWorld((u0 + u1) / 2, (v0 + v1) / 2);
        if ((mx - d.x) ** 2 / d.a ** 2 + (mz - d.z) ** 2 / d.b ** 2 > BLOCK_REACH) continue;
        this.block(u0, u1, v0, v1, H, e, frame, style);
      }
    }
  }

  /** One block: rows of houses along its north and south edges, then along its west and east edges between them. */
  block(x0, x1, z0, z1, H, e, frame, style) {
    const maxDepth = Math.min(x1 - x0, z1 - z0) / 2 - 1;
    const depth = () => Math.min(maxDepth, this.r(...H.depth));
    const dn = depth();
    const ds = depth();
    this.row(x0, x1, (a, b) => [a, b, z0, z0 + dn], H, e, 'x', frame, style);
    this.row(x0, x1, (a, b) => [a, b, z1 - ds, z1], H, e, 'x', frame, style);
    const dw = depth();
    const de = depth();
    this.row(z0 + dn, z1 - ds, (a, b) => [x0, x0 + dw, a, b], H, e, 'z', frame, style);
    this.row(z0 + dn, z1 - ds, (a, b) => [x1 - de, x1, a, b], H, e, 'z', frame, style);
  }

  /** Plots of random frontage from `from` to `to`; rect(a, b) gives each plot [x0, x1, z0, z1] in grid space. */
  row(from, to, rect, H, e, along, frame, style) {
    for (let a = from; a < to - H.front[0] * 0.5;) {
      const b = Math.min(to, a + this.r(...H.front));
      const [x0, x1, z0, z1] = rect(a, b);
      a = b;
      if (this.r() > H.fill || !this.free([[x0, z0], [x1, z0], [x0, z1], [x1, z1]].map(([u, v]) => frame.toWorld(u, v)), e)) continue;
      this.house(x0, x1, z0, z1, H, along, frame, style);
    }
  }

  /** A plot (its corners in world metres) is free inside the district, off the squares, away from landmarks and gates, and dry. */
  free(corners, e) {
    if (corners.some(([x, z]) => ((x - e.x) / e.a) ** 2 + ((z - e.z) / e.b) ** 2 > 1 || this.onPlaza(x, z))) return false;
    const xs = corners.map(([x]) => x);
    const zs = corners.map(([, z]) => z);
    const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
    for (const [sx, sz, sw, sd] of this.city.squares) {
      const [cx, cz] = [this.wx(sx), this.wz(sz)];
      if (x1 > cx - sw / 2 && x0 < cx + sw / 2 && z1 > cz - sd / 2 && z0 < cz + sd / 2) return false;
    }
    for (const k of this.keepOut) {
      const dx = k.x - Math.max(x0, Math.min(x1, k.x));
      const dz = k.z - Math.max(z0, Math.min(z1, k.z));
      if (dx * dx + dz * dz < k.r * k.r) return false;
    }
    return !corners.some(([x, z]) => this.shape.waterAt(x, z));
  }

  /**
   * A town house (plot in grid space): plastered walls and a roof with its ridge along the street (`roof`: gable, or a
   * low hip roof), or a Renaissance attic. Recorded in `houses` for its details and its windows.
   */
  house(x0, x1, z0, z1, H, along, frame, style) {
    const [cx, cz] = frame.toWorld((x0 + x1) / 2, (z0 + z1) / 2);
    const [w, d] = [x1 - x0, z1 - z0];
    const y = this.shape.heightAt(cx, cz) - SINK;
    const h = this.r(...H.height) + SINK;
    const across = along === 'x' ? d : w;
    const roof = across * this.r(...H.roof);
    const walls = this.C[H.walls ?? 'plaster'];
    const roofs = this.C[H.roofs ?? 'roof'];
    const plaster = walls[Math.floor(this.r(0, walls.length))];
    const tiles = roofs[Math.floor(this.r(0, roofs.length))];
    const yaw = frame.yaw + (along === 'x' ? Math.PI / 2 : 0); // the prism's ridge runs along its z
    const roofSize = along === 'x' ? [d, roof, w] : [w, roof, d];
    this.add('box', cx, y, cz, [w, h, d], plaster, { yaw: frame.yaw });
    let roofKind = H.roofKind ?? 'gable';
    if (this.r() < H.attic) {
      roofKind = 'attic';
      this.add('box', cx, y + h, cz, [w + 0.2, PARAPET, d + 0.2], this.C.attic, { yaw: frame.yaw });
      this.add('prism', cx, y + h, cz, [roofSize[0] * 0.8, roof * 0.5, roofSize[2] * 0.9], tiles, { yaw });
      const front = along === 'x' ? [[x0 + 0.5, (z0 + z1) / 2], [x1 - 0.5, (z0 + z1) / 2]] : [[(x0 + x1) / 2, z0 + 0.5], [(x0 + x1) / 2, z1 - 0.5]];
      for (const [pu, pv] of front) {
        const [px, pz] = frame.toWorld(pu, pv);
        this.add('pyramid', px, y + h + PARAPET, pz, [PINNACLE[0], PINNACLE[1], PINNACLE[0]], this.C.attic, { solid: false, yaw: frame.yaw });
      }
    } else if (roofKind === 'hip') {
      this.add('pyramid', cx, y + h, cz, [w, roof, d], tiles, { yaw: frame.yaw });
    } else {
      this.add('prism', cx, y + h, cz, roofSize, tiles, { yaw });
    }
    // Its long walls run along the street: across `w` for a row along x, else across `d`.
    this.houses.push({ x: cx, y, z: cz, ground: y + SINK, w, d, h, yaw: frame.yaw, along, style, roof: roofKind, wall: plaster });
  }

  /** Farmsteads (or villas) and orchards in the fields around the towns, off the rivers and the arena square. */
  countryside() {
    const { city, cfg } = this;
    const B = cfg.roam.bounds;
    const plaza = this.plaza;
    const open = (x, z) =>
      ((x - B.x) / B.a) ** 2 + ((z - B.z) / B.b) ** 2 < 0.8 &&
      (x / plaza.a) ** 2 + (z / plaza.b) ** 2 > 1 &&
      this.districts.every((d) => ((x - d.x) / d.a) ** 2 + ((z - d.z) / d.b) ** 2 > city.clear ** 2) &&
      this.keepOut.every((k) => Math.hypot(k.x - x, k.z - z) > k.r) &&
      this.shape.riverEdge(x, z) > city.trees.spread / 4;
    const spot = () => {
      for (let tries = 0; tries < 50; tries++) {
        const x = this.r(B.x - B.a, B.x + B.a);
        const z = this.r(B.z - B.b, B.z + B.b);
        if (open(x, z)) return [x, z];
      }
      return null;
    };
    const F = city.farms;
    for (let n = 0; n < F.count; n++) {
      const at = spot();
      if (!at) continue;
      const count = Math.round(this.r(...F.houses));
      for (let k = 0; k < count; k++) {
        const x = at[0] + this.r(-F.spread, F.spread);
        const z = at[1] + this.r(-F.spread, F.spread);
        if (!open(x, z)) continue;
        const [w, d, h] = [this.r(...F.size), this.r(...F.size) * 0.6, this.r(...F.height)];
        const yaw = this.r(0, TAU);
        const y = this.shape.heightAt(x, z) - SINK;
        this.add('box', x, y, z, [w, h + SINK, d], this.C[F.walls[k % F.walls.length]], { yaw });
        this.add('prism', x, y + h + SINK, z, [d, d * 0.8, w], this.C[F.roof], { yaw: yaw + Math.PI / 2 });
      }
    }
    const T = city.trees;
    const kinds = T.kinds ?? [{ shape: 'round', share: 1, colors: 'tree' }];
    const tree = (x, z) => {
      if (!open(x, z)) return;
      const s = this.r(...T.size);
      let pick = kinds.length > 1 ? this.r() : 0;
      const kind = kinds.find((k) => (pick -= k.share) < 0) ?? kinds[kinds.length - 1];
      const colors = this.C[kind.colors];
      this.trees.push({ x, y: this.shape.heightAt(x, z), z, s, shape: kind.shape, c: colors[Math.floor(this.r(0, colors.length))] });
    };
    const perCluster = Math.floor(T.count / (T.clusters * 2));
    for (let n = 0; n < T.clusters; n++) {
      const at = spot();
      if (at) for (let k = 0; k < perCluster; k++) tree(at[0] + this.r(-T.spread, T.spread), at[1] + this.r(-T.spread, T.spread));
    }
    while (this.trees.length < T.count) {
      const at = spot();
      if (!at) break;
      tree(...at);
    }
  }

  /**
   * The solid parts as collision bodies in a grid (cones, spires and domes as thinner cylinders, roofs lower; an arch
   * as its two piers and the band over its opening, so you can fly through it).
   */
  solidGrid() {
    const grid = new SolidGrid(this.cfg.roam.grid);
    const roof = this.city.roof;
    const box = (x, y, z, w, h, d, yaw) => grid.add({ type: 'box', center: new THREE.Vector3(x, y + h / 2, z), half: new THREE.Vector3(w / 2, h / 2, d / 2), yaw });
    for (const part of this.parts) {
      if (!part.solid) continue;
      const [w, h, d] = part.s;
      const { p, yaw } = part;
      if (part.kind === 'arch') {
        const pier = (w * (1 - ARCH.open)) / 2;
        for (const side of [-1, 1]) {
          const off = side * (w - pier) / 2;
          box(p.x + off * Math.cos(yaw), p.y, p.z - off * Math.sin(yaw), pier, h, d, yaw);
        }
        box(p.x, p.y + h * ARCH.top, p.z, w, h * (1 - ARCH.top), d, yaw);
      } else if (part.kind === 'box' || part.kind === 'prism' || part.kind === 'vault') {
        box(p.x, p.y, p.z, w, part.kind === 'box' ? h : h * roof, d, yaw);
      } else {
        const round = part.kind === 'cylinder' || part.kind === 'octagon';
        const hh = round ? h : h * roof;
        grid.add({ type: 'cylinder', center: new THREE.Vector3(p.x, p.y + hh / 2, p.z), radius: (round ? w / 2 : w * CONE_SOLID), half: hh / 2 });
      }
    }
    return grid;
  }
}
