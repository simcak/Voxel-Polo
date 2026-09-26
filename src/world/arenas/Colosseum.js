import * as THREE from 'three';
import { CONFIG } from '../../config.js';
import { TAU, rightFromYaw } from '../../core/math.js';
import { toon } from '../../render/materials.js';
import { Terrain } from '../Terrain.js';
import { ellipseBand, ellipsePoint, ellipseStations, instanced, inwardYaw, mergeGeometries, paint } from '../geometry.js';

// Model details of the building and of Rome around it (metres at pitch scale 1). The sizes that shape the
// arena live in CONFIG.arenas.colosseum; these only draw it.
const ARCH_SEGMENTS = 8;
const ARCH_MARGIN = 0.4;                          // stone between the top of an arch and the entablature
const COLUMN = { radius: 0.055, base: 0.5 };      // half-columns: radius as a share of the bay, base height
const CORNICE = 0.9;                              // how far a cornice ledge sticks out
const STATUE = { body: [0.8, 2.1, 0.6], head: 0.5, size: 1.5 };
const ATTIC = { window: [1.4, 2.2], shield: 1.1, pilaster: [0.9, 0.3], mast: 0.22, mastRoot: 3 };
const SEAT_BACK = 0.35;                           // fans sit this share of a row back from its front edge
const VOMITORIUM = { width: 1.6, height: 0.9 };   // openings in a wall between two tiers, as shares of the wall height
const PAINT_BAND = 0.55;                          // height of the painted band on the podium, as a share of it
const TREE = { cypress: [1.6, [9, 15]], pine: { trunk: [0.5, [9, 13]], crown: [[8, 11], 2.4] } };
const ROOF = 0.35;                                // roof height as a share of a house's width
const COLOSSUS = [                                // [x, y, z, width, height, depth] as shares of its height, bronze
  [0, 0.08, 0, 0.3, 0.16, 0.3],                   // pedestal (stone)
  [-0.05, 0.3, 0, 0.07, 0.28, 0.08], [0.05, 0.3, 0, 0.07, 0.28, 0.08], // legs
  [0, 0.56, 0, 0.18, 0.26, 0.1],                  // body
  [-0.12, 0.6, 0, 0.05, 0.22, 0.06], [0.13, 0.78, 0, 0.05, 0.24, 0.06], // arms, the right one raised
  [0, 0.74, 0, 0.09, 0.09, 0.09],                 // head
];
const RAYS = 7;                                   // the crown of rays over the Colossus' head
const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYLINDER = new THREE.CylinderGeometry(0.5, 0.5, 1, 10);
const forwardOf = (yaw, out = new THREE.Vector3()) => out.set(Math.sin(yaw), 0, Math.cos(yaw));
const offset = (e, d) => ({ a: e.a + d, b: e.b + d });

/** One bay of an arcade facing +Z: a wall panel `width` × `height`, `depth` thick, with a round-headed arch. */
function archPanel(width, height, open, sill, top, depth) {
  const r = open / 2;
  const spring = top - r;
  const shape = new THREE.Shape()
    .moveTo(-width / 2, 0)
    .lineTo(width / 2, 0)
    .lineTo(width / 2, height)
    .lineTo(-width / 2, height)
    .lineTo(-width / 2, 0);
  shape.holes.push(new THREE.Path().moveTo(-r, sill).lineTo(r, sill).lineTo(r, spring).absarc(0, spring, r, 0, Math.PI, false).lineTo(-r, sill));
  return new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: ARCH_SEGMENTS }).translate(0, 0, -depth / 2);
}

/**
 * The Flavian Amphitheatre as it stood new: a marble podium around the arena floor, the stands rising in
 * tiers to a colonnade, three storeys of arches with half-columns and statues, the attic with its masts
 * and the velarium awning, and Rome around it (houses, cypresses and pines, an aqueduct, the Colossus).
 * Every ring grows out from the flight area, so any pitch size fits. Fans fill wedges of the lower tiers.
 */
export class Colosseum {
  constructor(world, cfg) {
    const s = world.pitch.scale;
    Object.assign(this, { world, cfg, s, colors: cfg.colors, segments: cfg.segments });
    this.bands = [];        // ring geometry of the whole building, merged into one mesh
    this.boxes = [];        // box instances { p, yaw, s, c }
    this.columns = [];      // cylinder instances
    const { a, b } = world.pitch.bounds;
    this.base = { a: a + cfg.podium.gap * s, b: b + cfg.podium.gap * s }; // the podium wall around the arena floor
    this.benchSide = Math.sign(world.pitch.benchSpot(world.pitch.teams[0]).z) || 1;

    this.terrain = new Terrain(cfg.terrain, s);
    this.terrain.build(world);
    this.buildPodium();
    this.stands = this.buildCavea();
    this.buildFacade();
    this.buildVelarium();
    this.buildPulvinar();
    this.adSlots = this.buildBanners();
    this.buildBackdrop();
    world.add(
      new THREE.Mesh(mergeGeometries(this.bands), toon('#ffffff', { vertexColors: true, side: THREE.DoubleSide })),
      instanced(BOX, toon('#ffffff'), this.boxes),
      instanced(CYLINDER, toon('#ffffff'), this.columns),
    );
  }

  /** The ellipse `d` metres (at pitch scale 1) out from the podium wall. */
  ring(d) {
    return offset(this.base, d * this.s);
  }

  /** An upright band along ellipse `e` from height y0 to y1. */
  wall(e, y0, y1, color) {
    this.bands.push(paint(ellipseBand({ ...e, y: y0 }, { ...e, y: y1 }, this.segments), color));
  }

  /** A flat band between the ellipses `inner` and `outer` at height y. */
  floor(inner, outer, y, color) {
    this.bands.push(paint(ellipseBand({ ...inner, y }, { ...outer, y }, this.segments), color));
  }

  /** Items along ellipse `e` at the parameters `ts`: position, facing the arena, and the outward direction. */
  along(e, ts) {
    return ts.map((t) => {
      const yaw = inwardYaw(e.a, e.b, t);
      return { t, p: ellipsePoint(e.a, e.b, t), yaw, out: forwardOf(yaw).negate() };
    });
  }

  buildPodium() {
    const P = this.cfg.podium;
    const C = this.colors;
    const h = P.height * this.s;
    const rail = P.balustrade * this.s;
    this.wall(this.base, 0, h + rail, C.marble);
    this.wall(this.ring(-0.05), h * PAINT_BAND, h * PAINT_BAND + P.band * this.s, C.paint); // painted band, facing the arena
  }

  /**
   * The stands: tiers of rows (a riser and a seat each), a walkway and a low wall with openings between two
   * tiers, and a colonnade over the top. Returns the crowd sections.
   */
  buildCavea() {
    const V = this.cfg.cavea;
    const P = this.cfg.podium;
    const W = this.cfg.crowd;
    const C = this.colors;
    const s = this.s;
    const rows = V.tiers.reduce((n, t) => n + t.rows, 0);
    const rowDepth = (V.depth - V.tiers.length * V.walkway) / rows;
    const rowRise = (V.height - P.height - (V.tiers.length - 1) * V.wall) / rows;
    let d = V.walkway;   // metres out from the podium: a walkway runs along the top of the podium first
    let y = P.height;
    this.floor(this.ring(0), this.ring(d), y * s, C.travertineShade);
    const seatRows = [];
    V.tiers.forEach((tier, i) => {
      const color = C[tier.color];
      for (let r = 0; r < tier.rows; r++) {
        this.wall(this.ring(d), y * s, (y + rowRise) * s, color);
        y += rowRise;
        this.floor(this.ring(d), this.ring(d + rowDepth), y * s, color);
        if (i < W.tiers && r % W.stride === 0) seatRows.push({ e: this.ring(d + rowDepth * SEAT_BACK), y: y * s });
        d += rowDepth;
      }
      if (i === V.tiers.length - 1) return;
      this.wall(this.ring(d), y * s, (y + V.wall) * s, C.marble);
      this.vomitoria(this.ring(d), y * s, V.wall * s);
      y += V.wall;
      this.floor(this.ring(d), this.ring(d + V.walkway), y * s, C.travertineShade);
      d += V.walkway;
    });
    // The colonnade over the top rows, roofed over to the outer wall.
    const top = this.ring(d);
    const colY = y * s;
    const colH = V.colonnade * s;
    const bay = (2 * Math.PI * Math.sqrt((top.a ** 2 + top.b ** 2) / 2)) / this.cfg.facade.bays;
    for (const it of this.along(top, ellipseStations(top.a, top.b, this.cfg.facade.bays))) {
      const r = bay * COLUMN.radius * 2;
      this.columns.push({ p: it.p.setY(colY + colH / 2), s: [r, colH, r], c: C.marble });
    }
    this.floor(top, this.ring(V.depth + this.cfg.facade.gap), colY + colH, C.travertineShade);
    return this.crowdSections(seatRows, rowRise * W.stride * s);
  }

  /** Dark openings in a wall between two tiers: the vomitoria the crowd pours out of. */
  vomitoria(e, y, h) {
    for (const it of this.along(e, ellipseStations(e.a, e.b, this.cfg.cavea.vomitoria))) {
      const p = it.p.addScaledVector(it.out, -0.02).setY(y + (h * VOMITORIUM.height) / 2);
      this.boxes.push({ p, yaw: it.yaw, s: [h * VOMITORIUM.width, h * VOMITORIUM.height, 0.1], c: this.colors.gallery });
    }
  }

  /** Fans in `wedges` sections of the lower tiers, left to right as seen from the arena; cards follow the seats. */
  crowdSections(seatRows, cardHeight) {
    const W = this.cfg.crowd;
    const pitch = this.world.pitch;
    const edges = ellipseStations(this.base.a, this.base.b, W.wedges);
    const sections = [];
    for (let w = 0; w < W.wedges; w++) {
      const t0 = edges[w];
      const t1 = w + 1 < W.wedges ? edges[w + 1] : edges[0] + TAU;
      const span = (t1 - t0) * W.fill;
      const start = t0 + (t1 - t0 - span) / 2;
      const middle = start + span / 2;
      const team = pitch.teams.find((id) => pitch.defendSide(id) === Math.sign(Math.cos(middle))) ?? pitch.teams[w % 2];
      const rows = seatRows.map(({ e, y }) => Array.from({ length: W.seats }, (_, c) => {
        const t = start + ((c + 0.5) / W.seats) * span;
        return { pos: ellipsePoint(e.a, e.b, t).setY(y), yaw: inwardYaw(e.a, e.b, t) };
      }));
      const spacing = (row) => row[0].pos.distanceTo(row[1].pos);
      const front = spacing(rows[0]);
      for (const row of rows) {
        const k = spacing(row) / front; // rows further up are longer: their cards stretch to close the gaps
        for (const seat of row) seat.width = k;
      }
      sections.push({ team, rows, card: [front, cardHeight] });
    }
    return sections;
  }

  /** The outer wall: three arcades with half-columns and statues, the attic with windows, shields and masts. */
  buildFacade() {
    const F = this.cfg.facade;
    const C = this.colors;
    const s = this.s;
    const outer = this.ring(this.cfg.cavea.depth + F.gap);
    const inner = offset(outer, -F.ambulatory * s);
    const thick = F.thickness * s;
    const face = offset(outer, thick / 2);
    const stations = this.along(outer, ellipseStations(outer.a, outer.b, 2 * F.bays)); // bay centres (even) and edges (odd)
    const bay = stations[0].p.distanceTo(stations[2].p);
    const ent = F.entablature * s;
    let base = 0;
    F.stories.forEach((st) => {
      const h = st.height * s;
      const panel = archPanel(bay, h, st.arch * bay, st.sill * s, h - ent - ARCH_MARGIN * s, thick);
      const centres = stations.filter((_, k) => k % 2 === 0);
      this.world.add(instanced(panel, toon('#ffffff'), centres.map((it) => ({ p: it.p.clone().setY(base), yaw: it.yaw, c: C.travertine }))));
      const r = bay * COLUMN.radius;
      for (const it of stations.filter((_, k) => k % 2 === 1)) {
        const p = it.p.clone().addScaledVector(it.out, thick / 2);
        this.columns.push({ p: p.clone().setY(base + (h - ent) / 2), s: [2 * r, h - ent, 2 * r], c: C.travertine });
        this.boxes.push(
          { p: p.clone().setY(base + (COLUMN.base * s) / 2), yaw: it.yaw, s: [3 * r, COLUMN.base * s, 3 * r], c: C.travertineShade },
          { p: p.clone().setY(base + h - ent - (st.capital * s) / 2), yaw: it.yaw, s: [3 * r, st.capital * s, 3 * r], c: C.marble },
        );
      }
      if (st.statues) {
        for (const it of centres) {
          const p = it.p.clone().addScaledVector(it.out, thick / 4).setY(base + st.sill * s);
          const k = STATUE.size * s;
          this.boxes.push(
            { p: p.clone().setY(p.y + (STATUE.body[1] * k) / 2), yaw: it.yaw, s: STATUE.body.map((v) => v * k), c: C.statue },
            { p: p.clone().setY(p.y + STATUE.body[1] * k + (STATUE.head * k) / 2), yaw: it.yaw, s: STATUE.head * k, c: C.statue },
          );
        }
      }
      this.wall(offset(face, r), base + h - ent, base + h, C.travertine); // entablature
      this.floor(face, offset(face, CORNICE * s), base + h, C.travertineShade); // cornice
      if (base > 0) this.floor(inner, outer, base, C.travertineShade); // gallery floor
      base += h;
    });
    this.wall(inner, 0, base, C.gallery); // the dark back of the galleries, seen through the arches

    // Attic: a solid storey with windows and bronze shields between pilasters, the masts of the velarium on top.
    const attic = F.attic * s;
    this.wall(face, base, base + attic, C.travertine);
    this.floor(offset(face, -thick), offset(face, CORNICE * s), base + attic, C.travertineShade);
    stations.forEach((it, k) => {
      const p = it.p.clone().addScaledVector(it.out, thick / 2 + 0.05);
      if (k % 2 === 1) {
        const [pw, pd] = ATTIC.pilaster;
        this.boxes.push({ p: p.clone().setY(base + attic / 2), yaw: it.yaw, s: [pw * s, attic, pd * s], c: C.travertineShade });
        const root = base + attic - ATTIC.mastRoot * s;
        const mast = F.mast * s + ATTIC.mastRoot * s;
        this.columns.push({ p: p.clone().setY(root + mast / 2), s: [ATTIC.mast * 2 * s, mast, ATTIC.mast * 2 * s], c: C.wood });
      } else if (k % 4 === 0) {
        const [ww, wh] = ATTIC.window;
        this.boxes.push({ p: p.clone().setY(base + attic * 0.45), yaw: it.yaw, s: [ww * s, wh * s, 0.1], c: C.gallery });
      } else {
        this.boxes.push({ p: p.clone().setY(base + attic * 0.62), yaw: it.yaw, s: [2 * ATTIC.shield * s, 2 * ATTIC.shield * s, 0.15], c: C.bronze });
      }
    });
    this.top = { ring: outer, height: base + attic };
  }

  /** The velarium: striped canvas from the mast tops down over the upper stands, the arena left open. */
  buildVelarium() {
    const VL = this.cfg.velarium;
    const V = this.cfg.cavea;
    const high = this.top.height + this.cfg.facade.mast * this.s;
    const inner = this.ring(V.depth * (1 - VL.reach));
    const band = ellipseBand({ ...this.top.ring, y: high }, { ...inner, y: high - VL.drop * this.s }, this.cfg.facade.bays);
    const stripes = this.colors.canvas.map((c) => new THREE.Color(c));
    const cols = new Float32Array(band.attributes.position.count * 3);
    for (let i = 0; i < band.attributes.position.count; i++) cols.set(stripes[Math.floor(i / 6) % stripes.length].toArray(), i * 3);
    band.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    this.bands.push(band);
  }

  /** The emperor's box on the side of the penalty boxes: a platform on the podium under a purple canopy. */
  buildPulvinar() {
    const B = this.cfg.pulvinar;
    const C = this.colors;
    const s = this.s;
    const [it] = this.along(this.base, [(this.benchSide * Math.PI) / 2]);
    const right = rightFromYaw(it.yaw);
    const [w, d, h] = [B.width * s, B.depth * s, B.height * s];
    const floor = (this.cfg.podium.height + this.cfg.podium.balustrade) * s;
    const back = it.p.clone().addScaledVector(it.out, d / 2);
    this.boxes.push(
      { p: back.clone().setY(floor), yaw: it.yaw, s: [w, 0.4 * s, d], c: C.marble },
      { p: back.clone().setY(floor + h), yaw: it.yaw, s: [w + s, 0.5 * s, d + s], c: C.purple },
      { p: it.p.clone().setY(floor - 0.6 * s), yaw: it.yaw, s: [w, 1.2 * s, 0.15 * s], c: C.paint },
    );
    for (const side of [-1, 1]) {
      for (const depth of [0, d]) {
        const p = it.p.clone().addScaledVector(right, (side * w) / 2).addScaledVector(it.out, depth).setY(floor + h / 2);
        this.columns.push({ p, s: [0.5 * s, h, 0.5 * s], c: C.marble });
      }
    }
  }

  /** Ad banners hanging on the podium, opposite the emperor's box. */
  buildBanners() {
    const B = this.cfg.banners;
    const s = this.s;
    const top = this.cfg.podium.height * s;
    const slots = [];
    for (let k = 0; k < B.count; k++) {
      const x = (k - (B.count - 1) / 2) * B.spacing * s;
      const t = -this.benchSide * Math.acos(Math.max(-1, Math.min(1, x / this.base.a)));
      const [it] = this.along(this.base, [t]);
      const [w, h] = [B.width * s, B.height * s];
      const y = top - h / 2 - 0.2 * s;
      slots.push({ pos: it.p.clone().addScaledVector(it.out, -0.15).setY(y), yaw: it.yaw, width: w, height: h, lit: true });
      this.boxes.push({ p: it.p.clone().addScaledVector(it.out, -0.2).setY(top), yaw: it.yaw, s: [w + 0.6 * s, 0.25 * s, 0.25 * s], c: this.colors.wood });
    }
    return slots;
  }

  /** Rome around it: houses, cypresses and umbrella pines on the hills, an aqueduct and the Colossus. */
  buildBackdrop() {
    const B = this.cfg.backdrop;
    const C = this.colors;
    const { world, terrain, s } = this;
    const scatter = (cfg, place) => {
      for (let n = 0, tries = 0; n < cfg.count && tries < cfg.count * 20; tries++) {
        const angle = world.r(0, TAU);
        const radius = world.r(cfg.minRadius, cfg.maxRadius) * s;
        const x = Math.cos(angle) * radius;
        const z = Math.sin(angle) * radius;
        if (terrain.flatRatio(x, z) < 1) continue;
        place(x, terrain.heightAt(x, z), z);
        n++;
      }
    };
    const roofs = [];
    scatter(B.houses, (x, y, z) => {
      const [w, d, h] = [world.r(...B.houses.size), world.r(...B.houses.size), world.r(...B.houses.height)];
      const yaw = world.r(0, TAU);
      this.boxes.push({ p: new THREE.Vector3(x, y + h / 2, z), yaw, s: [w, h, d], c: world.r() < 0.5 ? C.plaster : C.travertine });
      roofs.push({ p: new THREE.Vector3(x, y + h + (ROOF * w) / 2, z), yaw: yaw + Math.PI / 4, s: [w * 0.72, ROOF * w, d * 0.72], c: C.roof });
    });
    const cones = [];
    scatter(B.cypresses, (x, y, z) => {
      const [width, height] = TREE.cypress;
      const h = world.r(...height);
      cones.push({ p: new THREE.Vector3(x, y + h / 2, z), s: [width, h, width], c: C.cypress });
    });
    scatter(B.pines, (x, y, z) => {
      const { trunk, crown } = TREE.pine;
      const h = world.r(...trunk[1]);
      const w = world.r(...crown[0]);
      this.columns.push({ p: new THREE.Vector3(x, y + h / 2, z), s: [trunk[0], h, trunk[0]], c: C.trunk });
      this.columns.push({ p: new THREE.Vector3(x, y + h, z), s: [w, crown[1], w], c: C.pine });
    });
    world.add(
      instanced(new THREE.ConeGeometry(0.5, 1, 4), toon('#ffffff'), roofs),
      instanced(new THREE.ConeGeometry(0.5, 1, 6), toon('#ffffff'), cones),
    );
    this.buildAqueduct(B.aqueduct);
    this.buildColossus(B.colossus);
  }

  /** A line of arches striding across the hills. */
  buildAqueduct(A) {
    const { world, terrain, s } = this;
    const from = new THREE.Vector3(A.from[0] * s, 0, A.from[1] * s);
    const to = new THREE.Vector3(A.to[0] * s, 0, A.to[1] * s);
    const dir = to.clone().sub(from);
    const step = dir.length() / A.arches;
    dir.normalize();
    const yaw = Math.atan2(-dir.z, dir.x); // the panels run along the line
    const panel = archPanel(step, A.height, step * 0.62, 0.1, A.height * 0.72, A.width);
    const items = [];
    for (let k = 0; k < A.arches; k++) {
      const p = from.clone().addScaledVector(dir, (k + 0.5) * step);
      p.y = terrain.heightAt(p.x, p.z) - 1;
      items.push({ p, yaw, c: this.colors.travertineShade });
    }
    world.add(instanced(panel, toon('#ffffff'), items));
  }

  /** Nero's bronze Colossus next to the amphitheatre, with its crown of rays. */
  buildColossus(K) {
    const { terrain, s } = this;
    const x = K.x * s;
    const z = K.z * s;
    const h = K.height * s;
    const y0 = terrain.heightAt(x, z);
    COLOSSUS.forEach(([px, py, pz, w, hh, d], i) => {
      this.boxes.push({ p: new THREE.Vector3(x + px * h, y0 + py * h, z + pz * h), s: [w * h, hh * h, d * h], c: i === 0 ? this.colors.travertine : this.colors.bronze });
    });
    const head = COLOSSUS[COLOSSUS.length - 1];
    for (let k = 0; k < RAYS; k++) {
      const a = Math.PI * (k / (RAYS - 1) - 0.5);
      const p = new THREE.Vector3(x + Math.sin(a) * 0.07 * h, y0 + head[1] * h + Math.cos(a) * 0.07 * h, z);
      this.boxes.push({ p, rz: -a, s: [0.012 * h, 0.07 * h, 0.012 * h], c: this.colors.bronze });
    }
  }
}
