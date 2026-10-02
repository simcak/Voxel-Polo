import { CONFIG } from '../config.js';

const P = CONFIG.palette;
const M = CONFIG.ui.cityMap;
const ARROW = { length: 5, width: 3 };  // pixels: you
const DOT = 3;                         // pixels: another person (LAN)
const EDGE = 5;                        // pixels: the arrow to the arena when it is off the map

const pictures = new WeakMap();

/**
 * The picture of the whole map of a region (its plan, ground and bounds) at `cityMap.metresPerPixel`, drawn once and
 * shared by the HUD map and the full map: { map: canvas, origin: [x, z] of its top left corner }.
 */
export function cityPicture(region) {
  if (!pictures.has(region)) pictures.set(region, paint(region));
  return pictures.get(region);
}

/**
 * The map of the city during free flight: a picture of the whole map drawn once from the city plan (the ground with
 * its hills, the rivers, the towns, every house, the walls, the landmarks and the arena), then every frame the part
 * round you, north up, with you as an arrow, the other people as dots and an arrow to the arena when it is out of view.
 */
export class CityMap {
  constructor(canvas, ctx) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d');
    this.ctx = ctx;
    this.region = null;
    this.others = null;             // () => positions of the other players of the shared world
    canvas.width = canvas.height = M.size;
  }

  draw() {
    const { ctx, g } = this;
    const region = ctx.pitch.region;
    const p = ctx.player;
    if (!region || !p) return;
    if (region !== this.region) Object.assign(this, cityPicture(region), { region });
    const S = M.size;
    const k = 1 / M.metresPerPixel;
    const view = (2 * M.radius) * k;  // map pixels across the canvas
    const cx = (p.pos.x - this.origin[0]) * k;
    const cz = (p.pos.z - this.origin[1]) * k;
    g.imageSmoothingEnabled = false;
    g.fillStyle = P.paper;
    g.fillRect(0, 0, S, S);
    g.drawImage(this.map, cx - view / 2, cz - view / 2, view, view, 0, 0, S, S);
    const scale = S / (2 * M.radius); // canvas pixels per metre
    const at = (x, z) => [S / 2 + (x - p.pos.x) * scale, S / 2 + (z - p.pos.z) * scale];
    // The arena: an arrow at the edge while it is off the map.
    const [ax, az] = at(0, 0);
    if (ax < 0 || ax > S || az < 0 || az > S) {
      const dx = ax - S / 2;
      const dz = az - S / 2;
      const t = (S / 2 - EDGE) / Math.max(Math.abs(dx), Math.abs(dz));
      arrow(g, S / 2 + dx * t, S / 2 + dz * t, dx, dz, M.arena);
    }
    for (const r of ctx.riders) {
      if (r === p || r.controller === 'ai' && !ctx.remote) continue;
      if (ctx.remote && (r.owner === null || r.owner === undefined)) continue;
      const [x, z] = at(r.pos.x, r.pos.z);
      g.fillStyle = CONFIG.teams[r.team].color;
      g.fillRect(Math.round(x - DOT / 2), Math.round(z - DOT / 2), DOT, DOT);
    }
    for (const pos of this.others?.() ?? []) {
      const [x, z] = at(pos.x, pos.z);
      g.fillStyle = P.ink;
      g.fillRect(Math.round(x - DOT / 2) - 1, Math.round(z - DOT / 2) - 1, DOT + 2, DOT + 2);
      g.fillStyle = P.marker;
      g.fillRect(Math.round(x - DOT / 2), Math.round(z - DOT / 2), DOT, DOT);
    }
    arrow(g, S / 2, S / 2, p.forward.x, p.forward.z, CONFIG.teams[p.team].color);
  }
}

function paint(region) {
  const { plan, bounds, cfg } = region;
  const k = 1 / M.metresPerPixel;
  const x0 = bounds.x - bounds.a;
  const z0 = bounds.z - bounds.b;
  const map = document.createElement('canvas');
  map.width = Math.ceil(2 * bounds.a * k);
  map.height = Math.ceil(2 * bounds.b * k);
  const g = map.getContext('2d');
  const X = (x) => (x - x0) * k;
  const Z = (z) => (z - z0) * k;
  const C = { ...cfg.terrain.colors };
  // The ground, darker up the hills.
  const step = M.sample;
  for (let py = 0; py < map.height; py += step) {
    for (let px = 0; px < map.width; px += step) {
      const x = x0 + (px + step / 2) / k;
      const z = z0 + (py + step / 2) / k;
      const h = region.heightAt(x, z);
      g.fillStyle = shaded(C.floor, Math.min(M.hillShadeMax, (Math.max(0, h) / M.hillStep) * M.hillShade));
      g.fillRect(px, py, step, step);
    }
  }
  // Towns, water, squares.
  for (const d of plan.districts) {
    if (!d.houses && !d.paved) continue;
    g.fillStyle = C.town;
    g.beginPath();
    g.ellipse(X(d.x), Z(d.z), d.a * k, d.b * k, 0, 0, Math.PI * 2);
    g.fill();
  }
  g.strokeStyle = P.water;
  g.lineCap = g.lineJoin = 'round';
  for (const w of plan.waters) {
    g.lineWidth = Math.max(1, w.width * k);
    g.beginPath();
    w.points.forEach(([x, z], i) => g[i ? 'lineTo' : 'moveTo'](X(x), Z(z)));
    if (w.closed) g.closePath();
    g.stroke();
  }
  // Every house as its footprint, then the walls and the landmarks' parts on top.
  g.fillStyle = M.house;
  for (const h of plan.houses) footprint(g, X(h.x), Z(h.z), h.w * k, h.d * k, h.yaw);
  for (const p of plan.parts) {
    if (!p.mark) continue;
    g.fillStyle = p.mark === 'wall' ? M.wall : M.landmark;
    footprint(g, X(p.p.x), Z(p.p.z), p.s[0] * k, p.s[2] * k, p.yaw);
  }
  // The arena's square and the building.
  g.fillStyle = C.plaza;
  g.beginPath();
  g.ellipse(X(0), Z(0), plan.plaza.a * k, plan.plaza.b * k, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = M.arena;
  const shell = region.shell.widest;
  g.beginPath();
  g.ellipse(X(0), Z(0), shell.a * k, shell.b * k, 0, 0, Math.PI * 2);
  g.fill();
  return { map, origin: [x0, z0] };
}


/** A rectangle w × d centred on (x, z), turned by `yaw` (map pixels). */
function footprint(g, x, z, w, d, yaw) {
  g.save();
  g.translate(x, z);
  g.rotate(-yaw);
  g.fillRect(-w / 2, -d / 2, Math.max(1, w), Math.max(1, d));
  g.restore();
}

/** An arrow at (x, y) pointing along (dx, dy), outlined; `size` { length, width } in pixels. */
export function arrow(g, x, y, dx, dy, color, size = ARROW) {
  const len = Math.hypot(dx, dy) || 1;
  const fx = dx / len;
  const fy = dy / len;
  g.beginPath();
  g.moveTo(x + fx * size.length, y + fy * size.length);
  g.lineTo(x - fx * size.width + fy * size.width, y - fy * size.width - fx * size.width);
  g.lineTo(x - fx * size.width - fy * size.width, y - fy * size.width + fx * size.width);
  g.closePath();
  g.fillStyle = color;
  g.fill();
  g.strokeStyle = P.ink;
  g.lineWidth = 1;
  g.stroke();
}

/** `hex` made darker by `amount` (0..1). */
function shaded(hex, amount) {
  const n = parseInt(hex.slice(1), 16);
  const f = 1 - amount;
  const c = (v) => Math.round(v * f);
  return `rgb(${c(n >> 16)}, ${c((n >> 8) & 255)}, ${c(n & 255)})`;
}
