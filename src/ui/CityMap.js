import { CONFIG } from '../config.js';

const P = CONFIG.palette;
const M = CONFIG.ui.cityMap;
const MC = M.colors;
const ARROW = { length: 7, width: 4 };  // pixels: you
const DOT = 4;                         // pixels: another person
const EDGE = 7;                        // pixels: the arrow to the arena when it is off the map
const OUTLINE = 1;                     // pixels of ink round markers
const HOUSE_EDGE = 1.5;                // picture pixels of the darker edge round a house (it stays a house when tiny)

const pictures = new WeakMap();

/**
 * The picture of the whole map of a region (its plan, ground and bounds) at `cityMap.metresPerPixel`, drawn once and
 * shared by the HUD map, the full map and the phone: { map: canvas, origin: [x, z] of its top left corner }.
 */
export function cityPicture(region) {
  if (!pictures.has(region)) pictures.set(region, paint(region));
  return pictures.get(region);
}

/**
 * Sizes a canvas for `w` × `h` CSS pixels at the screen's pixel density (sharp on HiDPI screens) and returns its
 * context drawing in CSS pixels. `style`: also sets the CSS size (otherwise the stylesheet sizes it).
 */
export function fitCanvas(canvas, w, h, style = false) {
  const dpr = globalThis.devicePixelRatio || 1;
  const width = Math.max(1, Math.round(w * dpr));
  const height = Math.max(1, Math.round(h * dpr));
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  if (style) Object.assign(canvas.style, { width: `${w}px`, height: `${h}px` });
  const g = canvas.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  return g;
}

/** Draws part of the map picture into `g`: smooth when the picture is shrunk, crisp pixels when it is enlarged. */
export function drawPicture(g, map, sx, sy, sw, sh, w, h) {
  g.imageSmoothingEnabled = sw > w * g.getTransform().a;
  g.drawImage(map, sx, sy, sw, sh, 0, 0, w, h);
}

/**
 * The map of the city during free flight: the part of the map picture round you, north up, with you as an arrow, the
 * other people as dots, an N at the top and an arrow to the arena when it is out of view.
 */
export class CityMap {
  constructor(canvas, ctx) {
    this.canvas = canvas;
    this.ctx = ctx;
    this.region = null;
    this.others = null;             // () => positions of the other players of the shared world
  }

  draw() {
    const { ctx } = this;
    const region = ctx.pitch.region;
    const p = ctx.player;
    if (!region || !p) return;
    if (region !== this.region) Object.assign(this, cityPicture(region), { region });
    const S = M.size;
    const g = fitCanvas(this.canvas, S, S, true);
    const k = 1 / M.metresPerPixel;
    const view = 2 * M.radius * k;  // map pixels across the canvas
    const cx = (p.pos.x - this.origin[0]) * k;
    const cz = (p.pos.z - this.origin[1]) * k;
    g.fillStyle = MC.ground;
    g.fillRect(0, 0, S, S);
    drawPicture(g, this.map, cx - view / 2, cz - view / 2, view, view, S, S);
    const scale = S / (2 * M.radius); // canvas pixels per metre
    const at = (x, z) => [S / 2 + (x - p.pos.x) * scale, S / 2 + (z - p.pos.z) * scale];
    // The arena: an arrow at the edge while it is off the map.
    const [ax, az] = at(0, 0);
    if (ax < 0 || ax > S || az < 0 || az > S) {
      const dx = ax - S / 2;
      const dz = az - S / 2;
      const t = (S / 2 - EDGE) / Math.max(Math.abs(dx), Math.abs(dz));
      arrow(g, S / 2 + dx * t, S / 2 + dz * t, dx, dz, MC.arena);
    }
    for (const pos of this.others?.() ?? []) dot(g, ...at(pos.x, pos.z), DOT, P.marker);
    if (p.mode !== 'fly') dot(g, ...at(p.scooterPos.x, p.scooterPos.z), DOT, P.wood); // your scooter, parked or fallen
    north(g, S);
    arrow(g, S / 2, S / 2, p.forward.x, p.forward.z, P.highlight);
  }
}

function paint(region) {
  const { plan, bounds } = region;
  const k = 1 / M.metresPerPixel;
  const x0 = bounds.x - bounds.a;
  const z0 = bounds.z - bounds.b;
  const map = document.createElement('canvas');
  map.width = Math.ceil(2 * bounds.a * k);
  map.height = Math.ceil(2 * bounds.b * k);
  const g = map.getContext('2d');
  const X = (x) => (x - x0) * k;
  const Z = (z) => (z - z0) * k;
  g.drawImage(ground(region, map.width, map.height, x0, z0, k), 0, 0, map.width, map.height); // smoothed, no blocks
  // Towns, then water with a darker bank.
  g.fillStyle = MC.town;
  for (const d of plan.districts) {
    if (!d.houses && !d.paved) continue;
    g.beginPath();
    g.ellipse(X(d.x), Z(d.z), d.a * k, d.b * k, 0, 0, Math.PI * 2);
    g.fill();
  }
  g.lineCap = g.lineJoin = 'round';
  for (const [colour, extra] of [[MC.waterEdge, 2], [MC.water, 0]]) {
    g.strokeStyle = colour;
    for (const w of plan.waters) {
      g.lineWidth = Math.max(1, w.width * k) + extra;
      g.beginPath();
      w.points.forEach(([x, z], i) => g[i ? 'lineTo' : 'moveTo'](X(x), Z(z)));
      if (w.closed) g.closePath();
      g.stroke();
    }
  }
  // Every house with a darker edge, then the walls and the landmarks (outlined in ink) on top.
  for (const h of plan.houses) {
    g.fillStyle = MC.houseEdge;
    footprint(g, X(h.x), Z(h.z), h.w * k + HOUSE_EDGE, h.d * k + HOUSE_EDGE, h.yaw);
    g.fillStyle = MC.house;
    footprint(g, X(h.x), Z(h.z), h.w * k - HOUSE_EDGE / 2, h.d * k - HOUSE_EDGE / 2, h.yaw);
  }
  g.lineWidth = 1;
  g.strokeStyle = MC.landmarkEdge;
  for (const p of plan.parts) {
    if (!p.mark) continue;
    g.fillStyle = p.mark === 'wall' ? MC.wall : MC.landmark;
    footprint(g, X(p.p.x), Z(p.p.z), p.s[0] * k, p.s[2] * k, p.yaw, p.mark !== 'wall');
  }
  // The arena's square and the building.
  g.fillStyle = MC.plaza;
  g.beginPath();
  g.ellipse(X(0), Z(0), plan.plaza.a * k, plan.plaza.b * k, 0, 0, Math.PI * 2);
  g.fill();
  const shell = region.shell.widest;
  g.beginPath();
  g.ellipse(X(0), Z(0), shell.a * k, shell.b * k, 0, 0, Math.PI * 2);
  g.fillStyle = MC.arena;
  g.fill();
  g.lineWidth = 2;
  g.strokeStyle = MC.arenaEdge;
  g.stroke();
  return { map, origin: [x0, z0] };
}

/** The ground of the map, darker up the hills: one pixel per `cityMap.sample` picture pixels, smoothed when drawn. */
function ground(region, width, height, x0, z0, k) {
  const step = M.sample;
  const small = document.createElement('canvas');
  small.width = Math.ceil(width / step);
  small.height = Math.ceil(height / step);
  const g = small.getContext('2d');
  const img = g.createImageData(small.width, small.height);
  const base = parseInt(MC.ground.slice(1), 16);
  for (let py = 0; py < small.height; py++) {
    for (let px = 0; px < small.width; px++) {
      const h = region.heightAt(x0 + ((px + 0.5) * step) / k, z0 + ((py + 0.5) * step) / k);
      const f = 1 - Math.min(M.hillShadeMax, (Math.max(0, h) / M.hillStep) * M.hillShade);
      const i = (py * small.width + px) * 4;
      img.data[i] = (base >> 16) * f;
      img.data[i + 1] = ((base >> 8) & 255) * f;
      img.data[i + 2] = (base & 255) * f;
      img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return small;
}

/** A rectangle w × d centred on (x, z), turned by `yaw` (map pixels); `outline` strokes it too. */
function footprint(g, x, z, w, d, yaw, outline = false) {
  g.save();
  g.translate(x, z);
  g.rotate(-yaw);
  g.fillRect(-w / 2, -d / 2, Math.max(1, w), Math.max(1, d));
  if (outline) g.strokeRect(-w / 2, -d / 2, Math.max(1, w), Math.max(1, d));
  g.restore();
}

/** A square dot of `size` px at (x, y) with an ink outline. */
export function dot(g, x, y, size, color) {
  g.fillStyle = P.ink;
  g.fillRect(Math.round(x - size / 2) - OUTLINE, Math.round(y - size / 2) - OUTLINE, size + 2 * OUTLINE, size + 2 * OUTLINE);
  g.fillStyle = color;
  g.fillRect(Math.round(x - size / 2), Math.round(y - size / 2), size, size);
}

/** The letter of the north at the top of a square map `size` px wide. */
function north(g, size) {
  g.font = `${CONFIG.fullMap.font.weight} ${M.north}px ${CONFIG.ui.fontRead}`;
  g.textAlign = 'center';
  g.textBaseline = 'top';
  g.lineWidth = 3;
  g.strokeStyle = P.paper;
  g.fillStyle = P.ink;
  g.strokeText(CONFIG.ui.map.north, size / 2, OUTLINE * 2);
  g.fillText(CONFIG.ui.map.north, size / 2, OUTLINE * 2);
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
  g.lineWidth = 1.5;
  g.stroke();
}
