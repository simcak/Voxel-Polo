import * as THREE from 'three';
import { CONFIG } from '../../config.js';
import { TAU } from '../../core/math.js';
import { flat, pixelTexture, toon, unlit } from '../../render/materials.js';
import { DRAW_ORDER } from '../../render/Renderer.js';
import { Terrain } from '../Terrain.js';
import { ellipseBand, ellipseCrowd, ellipsePoint, ellipseStations, instanced, inwardYaw, mergeGeometries, paint } from '../geometry.js';
import { arenaShell, cityPlan } from '../krakow/plan.js';
import { City } from '../krakow/City.js';

// Model details of the arena (metres at pitch scale 1); the sizes that shape it live in CONFIG.arenas.krakow.tauron.
const SEAT_BACK = 0.35;                          // fans sit this share of a row back from its front edge
const ENTRANCE = { count: 4, size: [16, 6, 4] }; // glass entrance halls round the foot of the facade
const TRUSS = { every: 12, size: [0.5, 2.2, 0.5] }; // lighting trusses hanging under the inner edge of the roof
const LED_DOTS = 0.08;                           // share of LED pixels that sparkle white
const FIELD_HASH = [127.1, 311.7, 43758.5453];   // a fixed hash picks the colour of each field
const PAVING = 0.5;                               // the arena square is painted over the ground, before the grass (DRAW_ORDER)
const HILL = 2;                                  // metres over the valley floor where grassy slopes take over from the fields

/**
 * Tauron Arena Kraków in the fields east of Renaissance Kraków: two tiers of seats with an LED ribbon between them,
 * the swelling facade of glass and scrolling LED bands in the team colours, and a roof ring left open over the
 * flight area (you fly in from above). Around it the whole city of the plan (see krakow/plan.js). Every ring of the
 * arena grows out from the flight area, so any pitch size fits; the city stays the same.
 */
export class Krakow {
  constructor(world, cfg) {
    const s = world.pitch.scale;
    Object.assign(this, { world, cfg, s, T: cfg.tauron, colors: cfg.colors, segments: cfg.segments });
    this.plan = cityPlan(cfg);
    this.shell = arenaShell(world.pitch.bounds, s, this.T);
    this.bands = [];
    this.boxes = [];
    this.buildGround();
    this.stands = this.buildStands();
    this.buildFacade();
    this.buildRoof();
    this.adSlots = this.buildAdSlots();
    world.add(
      new THREE.Mesh(mergeGeometries(this.bands), toon('#ffffff', { vertexColors: true, side: THREE.DoubleSide })),
      instanced(new THREE.BoxGeometry(1, 1, 1), toon('#ffffff'), this.boxes),
    );
    this.city = new City(world, this.plan, cfg.terrain.water);
  }

  update(dt, time) {
    this.led.map.offset.x = (time * this.T.led.speed) % 1;
    this.city.update(time);
  }

  /** The ground of the whole map: fields in a patchwork, the towns, the river beds, and the paved arena square. */
  buildGround() {
    const { cfg, plan } = this;
    const terrain = new Terrain(cfg.terrain, 1, { origin: cfg.roam.origin, rivers: plan.waters });
    const C = terrain.colors;
    const plaza = this.shell.widest;
    const k = this.T.plaza;
    const [fx, fz] = cfg.terrain.fieldSize;
    const water = cfg.terrain.water.level;
    const fields = C.fields.map((c) => new THREE.Color(c));
    const high = new THREE.Color(C.high);
    terrain.build(this.world, (x, z, y, out, inside) => {
      if (y < water) return out.set(C.bed);
      if (plan.districts.some((d) => d.houses && ((x - d.x) / d.a) ** 2 + ((z - d.z) / d.b) ** 2 <= 1)) return out.set(C.town);
      if (!inside || y > HILL) return out.set(C.low).lerp(high, Math.min(1, y / terrain.hills.amplitude));
      const h = Math.sin(Math.floor(x / fx) * FIELD_HASH[0] + Math.floor(z / fz) * FIELD_HASH[1]) * FIELD_HASH[2];
      return out.copy(fields[Math.floor((h - Math.floor(h)) * fields.length)]);
    });
    // The paved square round the arena, with a smooth edge (the ground mesh is too coarse for one).
    const paving = new THREE.Mesh(
      new THREE.CircleGeometry(1, this.segments).scale(plaza.a * k, plaza.b * k, 1).rotateX(-Math.PI / 2),
      flat(C.plaza, { depthTest: false, depthWrite: false }),
    );
    paving.renderOrder = DRAW_ORDER.ground + PAVING;
    this.world.add(paving);
  }

  /** The ellipse `d` metres (at pitch scale 1) out from the edge of the flight area. */
  ring(d) {
    return this.shell.ring(d);
  }

  wall(e, y0, y1, color) {
    this.bands.push(paint(ellipseBand({ ...e, y: y0 }, { ...e, y: y1 }, this.segments), color));
  }

  floor(inner, outer, y, color) {
    this.bands.push(paint(ellipseBand({ ...inner, y }, { ...outer, y }, this.segments), color));
  }

  /** Two tiers of rows, a concourse and the LED ribbon between them. Returns the crowd sections. */
  buildStands() {
    const { T, s } = this;
    const C = this.colors;
    let d = T.gap;
    let y = T.podium;
    this.wall(this.ring(d), 0, y * s, C.concrete);
    const seatRows = [];
    let rowRise = 0;
    T.tiers.forEach((tier, i) => {
      const rowDepth = tier.depth / tier.rows;
      rowRise = tier.height / tier.rows;
      for (let r = 0; r < tier.rows; r++) {
        this.wall(this.ring(d), y * s, (y + rowRise) * s, C[tier.color]);
        y += rowRise;
        this.floor(this.ring(d), this.ring(d + rowDepth), y * s, C.concrete);
        if (i < T.crowd.tiers && r % T.crowd.stride === 0) seatRows.push({ e: this.ring(d + rowDepth * SEAT_BACK), y: y * s });
        d += rowDepth;
      }
      if (i === T.tiers.length - 1) return;
      this.floor(this.ring(d), this.ring(d + T.concourse), y * s, C.concrete);
      d += T.concourse;
      this.ribbonRing = { e: this.ring(d - 0.05), y: (y + T.ribbon / 2) * s };
      this.wall(this.ring(d), y * s, (y + T.ribbon) * s, C.ribbon);
      y += T.ribbon;
    });
    this.standsTop = { d, y };
    // The back wall up to the roof (the inside of the facade).
    this.wall(this.ring(d), y * s, this.shell.roof, C.concrete);
    this.floor(this.ring(d), this.shell.outer, y * s, C.concrete);
    return ellipseCrowd(this.world.pitch, this.shell.base, seatRows, T.crowd, rowRise * T.crowd.stride * s);
  }

  /** The facade swells out and back in: bands of dark glass and of LED strips scrolling in the team colours. */
  buildFacade() {
    const { T, s } = this;
    const C = this.colors;
    const F = T.facade;
    const H = F.height * s;
    const at = (y) => this.ring(this.T.gap + this.standsDepth() + F.gap + F.bulge * Math.sin((Math.PI * y) / H));
    const led = [];
    for (let k = 0; k < F.bands; k++) {
      const y0 = (k / F.bands) * H;
      const y1 = ((k + 1) / F.bands) * H;
      const band = ellipseBand({ ...at(y0), y: y0 }, { ...at(y1), y: y1 }, this.segments);
      if (k % 2) led.push(withRepeatUV(band, T.led.repeat));
      else this.bands.push(paint(band, C.glass));
    }
    this.led = unlit('#ffffff', { map: this.ledTexture(), side: THREE.DoubleSide });
    this.world.add(new THREE.Mesh(mergeUV(led), this.led));
    this.wall(this.shell.outer, H, this.shell.roof, C.roofMetal);
    // Glass entrance halls at the foot of the facade.
    const outer = this.shell.outer;
    for (const t of ellipseStations(outer.a, outer.b, ENTRANCE.count, Math.PI / 4, Math.PI / 4 + TAU)) {
      const [w, h, d] = ENTRANCE.size.map((v) => v * s);
      const p = ellipsePoint(outer.a, outer.b, t);
      const yaw = inwardYaw(outer.a, outer.b, t);
      this.boxes.push({ p: p.addScaledVector(new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)), -d / 2).setY(h / 2), yaw, s: [w, h, d], c: C.frame });
    }
  }

  /** Total depth of the stands (m at scale 1). */
  standsDepth() {
    return this.T.tiers.reduce((sum, t) => sum + t.depth, 0) + this.T.concourse;
  }

  /** The roof: a flat ring from the facade in over the stands, open over the flight area, with lighting trusses. */
  buildRoof() {
    const { T, s } = this;
    const C = this.colors;
    const R = T.roof;
    const inner = this.ring(T.gap + R.reach);
    const top = this.shell.roof;
    const under = top - R.thickness * s;
    this.floor(inner, this.shell.outer, top, C.roofMetal);
    this.floor(inner, this.shell.outer, under, C.frame);
    this.wall(inner, under, top, C.roofMetal);
    const count = Math.round((TAU * Math.sqrt((inner.a ** 2 + inner.b ** 2) / 2)) / (TRUSS.every * s));
    for (const t of ellipseStations(inner.a, inner.b, count)) {
      const [w, h, d] = TRUSS.size.map((v) => v * s);
      this.boxes.push({ p: ellipsePoint(inner.a, inner.b, t).setY(under - h / 2), yaw: inwardYaw(inner.a, inner.b, t), s: [w, h, d], c: C.frame });
    }
  }

  /** Ads: big panels on the facade over two entrances, and screens along the LED ribbon facing the pitch. */
  buildAdSlots() {
    const { T, s } = this;
    const A = T.ads;
    const slots = [];
    const w = this.shell.widest;
    for (const t of ellipseStations(w.a, w.b, A.outside, Math.PI / 2, Math.PI / 2 + TAU)) {
      const yaw = inwardYaw(w.a, w.b, t) + Math.PI;
      const p = ellipsePoint(w.a + 0.4, w.b + 0.4, t).setY((T.facade.height * s) / 2);
      slots.push({ pos: p, yaw, width: A.width * s, height: A.height * s, lit: true });
    }
    const r = this.ribbonRing;
    for (const t of ellipseStations(r.e.a, r.e.b, A.ribbon, Math.PI / A.ribbon, Math.PI / A.ribbon + TAU)) {
      slots.push({ pos: ellipsePoint(r.e.a, r.e.b, t).setY(r.y), yaw: inwardYaw(r.e.a, r.e.b, t), width: A.ribbonWidth * s, height: T.ribbon * s * 0.9, lit: true });
    }
    return slots;
  }

  /** The LED strip: chevrons in the colours of the two teams with white sparkles, tiled round the building. */
  ledTexture() {
    const [w, h] = this.T.led.pixels;
    const [a, b] = this.world.pitch.teams.map((id) => CONFIG.teams[id]);
    return pixelTexture(w, h, (ctx, W, H, rnd) => {
      ctx.fillStyle = this.colors.glass;
      ctx.fillRect(0, 0, W, H);
      for (let x = 0; x < W; x++) {
        for (let y = 0; y < H; y++) {
          const phase = (x + Math.abs(y - H / 2)) % (W / 4);
          if (phase > W / 8) continue;
          ctx.fillStyle = x < W / 2 ? (phase < W / 16 ? a.color : a.light) : phase < W / 16 ? b.color : b.light;
          ctx.fillRect(x, y, 1, 1);
        }
      }
      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < W * H * LED_DOTS; i++) ctx.fillRect(Math.floor(rnd() * W), Math.floor(rnd() * H), 1, 1);
    }, { seed: 14 });
  }
}

/** Adds texture coordinates to an ellipse band: u runs round it `repeat` times, v from its bottom to its top. */
function withRepeatUV(band, repeat) {
  const pos = band.attributes.position;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const t = Math.atan2(pos.getZ(i), pos.getX(i));
    uv[i * 2] = ((t < 0 ? t + TAU : t) / TAU) * repeat;
    uv[i * 2 + 1] = i % 6 === 2 || i % 6 === 3 || i % 6 === 5 ? 1 : 0; // the outer (upper) edge of each quad
  }
  // The last quad of the ring wraps from u ≈ repeat back to 0: keep it running on past `repeat`.
  for (let i = pos.count - 6; i < pos.count; i++) if (uv[i * 2] < repeat / 2) uv[i * 2] += repeat;
  band.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return band;
}

/** Merges bands that carry positions and texture coordinates. */
function mergeUV(list) {
  const out = mergeGeometries(list);
  const uv = new Float32Array(list.reduce((n, g) => n + g.attributes.uv.array.length, 0));
  let offset = 0;
  for (const g of list) {
    uv.set(g.attributes.uv.array, offset);
    offset += g.attributes.uv.array.length;
  }
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return out;
}
