import { CONFIG } from '../config.js';
import { DISTRICT_TIERS } from '../../shared/src/constants.js';
import { houseIndex } from '../world/Pois.js';
import { arrow, cityPicture, dot, drawPicture } from './CityMap.js';
import { iconArt } from './icons.js';

const FM = CONFIG.fullMap;
const PO = CONFIG.poi;
const P = CONFIG.palette;
const MC = CONFIG.ui.cityMap.colors;
const PICTURE_PX = 1 / CONFIG.ui.cityMap.metresPerPixel; // pixels of the city picture per metre
const ICON_ART = 8;              // icons are 8 × 8 pixels (ui/icons.js)

/** Draws an 8 × 8 icon of ui/icons.js centred on (x, y), `size` pixels wide. */
export function drawIcon(g, name, x, y, size) {
  const art = iconArt(name);
  if (!art) return;
  const px = size / ICON_ART;
  const left = Math.round(x - size / 2);
  const top = Math.round(y - size / 2);
  art.rows.forEach((row, ry) => [...row].forEach((ch, rx) => {
    if (!art.colors[ch]) return;
    g.fillStyle = art.colors[ch];
    g.fillRect(left + rx * px, top + ry * px, Math.ceil(px), Math.ceil(px));
  }));
}

const font = (px) => `${FM.font.weight} ${px}px ${CONFIG.ui.fontRead}`;
const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

const LEFT_OF = { left: 0, center: 0.5, right: 1 }; // share of a name's width left of its spot, by its alignment

/**
 * Names in the order given (most important first), each at the first of its spots where it lies wholly on the map and
 * covers no name already placed and none of the `taken` boxes (icons), or left out. A name is
 * { text, size, spots: [[x, y, align: 'left' | 'center' | 'right']] }; returns those that fit, at their spot.
 */
function placeLabels(g, names, taken, width, height) {
  const placed = [];
  for (const n of names) {
    g.font = font(n.size);
    const text = g.measureText(n.text).width;
    const w = text + 2 * FM.labelPad;
    const h = n.size + 2 * FM.labelPad;
    for (const [x, y, align] of n.spots) {
      const box = { x: x - text * LEFT_OF[align] - FM.labelPad, y: y - h / 2, w, h };
      if (box.x < 0 || box.y < 0 || box.x + box.w > width || box.y + box.h > height || taken.some((t) => overlaps(t, box))) continue;
      taken.push(box);
      placed.push({ ...n, x, y, align });
      break;
    }
  }
  return placed;
}

function drawLabel(g, n) {
  g.font = font(n.size);
  g.textAlign = n.align;
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.lineWidth = FM.halo;
  g.strokeStyle = P.paper;
  g.fillStyle = P.ink;
  g.strokeText(n.text, n.x, n.y);
  g.fillText(n.text, n.x, n.y);
}

/**
 * Draws the city map into a 2D context (drawing in CSS pixels, see fitCanvas).
 *   view: { width, height, center: { x, z }, scale: pixels per metre, zoom }
 *   data: { region, worldId, pois, kinds: Set of the kinds shown, auctions, me: { pos, forward }, others: [pos],
 *           scooter: { x, z } | null, focus: { x, z } | null, tiers: boolean, time,
 *           names: { districts, landmarks, places } (which names to show; default all) }
 * Order: the picture, price bands, buildings up for auction, names (culled by priority: the arena, districts, places,
 * landmarks), the icons of the places above them, then the players, your scooter and you last.
 * Returns the places as drawn [{ poi, x, y }] (for hovering).
 */
export function drawMap(g, view, data) {
  const { width, height, center, scale, zoom } = view;
  const { region, worldId, pois, kinds, auctions, me, others, scooter, focus, tiers, time } = data;
  const names = { districts: true, landmarks: true, places: true, ...data.names };
  const { map, origin } = cityPicture(region);
  g.fillStyle = MC.ground; // the land beyond the edge of the map
  g.fillRect(0, 0, width, height);
  const srcW = (width / scale) * PICTURE_PX;
  const srcH = (height / scale) * PICTURE_PX;
  drawPicture(g, map, (center.x - origin[0]) * PICTURE_PX - srcW / 2, (center.z - origin[1]) * PICTURE_PX - srcH / 2, srcW, srcH, width, height);
  const at = (x, z) => [width / 2 + (x - center.x) * scale, height / 2 + (z - center.z) * scale];

  // Price bands round the arena (nearer is dearer), when asked for.
  if (tiers) {
    const [ax, az] = at(0, 0);
    for (const t of DISTRICT_TIERS.filter((x) => Number.isFinite(x.maxDistance)).reverse()) {
      g.beginPath();
      g.arc(ax, az, t.maxDistance * scale, 0, Math.PI * 2);
      g.fillStyle = FM.tierColors[t.tier];
      g.globalAlpha = FM.tierAlpha;
      g.fill();
      g.globalAlpha = 1;
      g.setLineDash(FM.tierDash);
      g.strokeStyle = FM.tierColors[t.tier];
      g.lineWidth = FM.line;
      g.stroke();
      g.setLineDash([]);
    }
  }

  // Buildings up for auction.
  g.strokeStyle = PO.highlight.color;
  g.lineWidth = FM.highlightLine;
  const pad = FM.iconPad;
  for (const a of auctions ?? []) {
    if (!kinds.has('AUCTION')) break;
    const house = region.plan.houses[houseIndex(a.buildingId, worldId)];
    if (!house) continue;
    const [x, y] = at(house.x, house.z);
    g.save();
    g.translate(x, y);
    g.rotate(-house.yaw);
    g.strokeRect((-house.w / 2) * scale - pad, (-house.d / 2) * scale - pad, house.w * scale + 2 * pad, house.d * scale + 2 * pad);
    g.restore();
  }

  // The places on screen, their icons first claim their room.
  const half = FM.icon / 2 + pad;
  const drawn = [];
  for (const poi of pois) {
    if (!kinds.has(poi.kind)) continue;
    const [x, y] = at(poi.position.x, poi.position.z);
    if (x < -half || y < -half || x > width + half || y > height + half) continue;
    drawn.push({ poi, x, y });
  }
  const taken = drawn.map(({ x, y }) => ({ x: x - half, y: y - half, w: 2 * half, h: 2 * half }));
  const place = (text, spots, size) => ({ text, spots, size });
  const centred = (x, z) => [...at(x, z), 'center'];
  // A place's name right of its icon, else left of it.
  const beside = (d) => [[d.x + half + FM.labelGap, d.y, 'left'], [d.x - half - FM.labelGap, d.y, 'right']];
  const arena = drawn.find((d) => d.poi.kind === 'ARENA');
  const wanted = [
    arena ? place(arena.poi.label, beside(arena), FM.font.label) : place(region.cfg.name, [centred(0, 0)], FM.font.district),
    // A district's name in its middle, else at its north or south edge (places crowd the middle of a town).
    ...(names.districts ? region.plan.districts.filter((d) => d.name).map((d) => place(d.name, [centred(d.x, d.z), centred(d.x, d.z - d.b), centred(d.x, d.z + d.b)], FM.font.district)) : []),
    ...(names.places ? drawn.filter((d) => d !== arena).map((d) => place(d.poi.label, beside(d), FM.font.label)) : []),
    ...(names.landmarks && zoom >= FM.landmarkZoom ? region.plan.labels.filter((l) => l.id).map((l) => place(l.name, [centred(l.x, l.z)], FM.font.label)) : []),
  ];
  for (const n of placeLabels(g, wanted, taken, width, height)) drawLabel(g, n);
  for (const { poi, x, y } of drawn) {
    g.fillStyle = P.ink;
    g.fillRect(x - half - 1, y - half - 1, 2 * half + 2, 2 * half + 2);
    g.fillStyle = PO.kinds[poi.kind].color;
    g.fillRect(x - half, y - half, 2 * half, 2 * half);
    drawIcon(g, PO.kinds[poi.kind].icon, x, y, FM.icon);
  }

  // A place shown from the quest log.
  if (focus) {
    const [x, y] = at(focus.x, focus.z);
    const r = FM.focusPulse[0] + Math.sin(time * FM.focusPulse[1]) * (FM.focusPulse[0] / 3);
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.strokeStyle = P.danger;
    g.lineWidth = FM.highlightLine;
    g.stroke();
  }

  // Players: the others as dots, your scooter, you as an arrow.
  for (const pos of others ?? []) dot(g, ...at(pos.x, pos.z), FM.playerDot, P.marker);
  if (scooter) dot(g, ...at(scooter.x, scooter.z), FM.playerDot, P.wood);
  if (me) {
    const [x, y] = at(me.pos.x, me.pos.z);
    g.beginPath();
    g.arc(x, y, FM.arrow.length + FM.halo, 0, Math.PI * 2);
    g.fillStyle = P.paper;
    g.fill();
    g.strokeStyle = P.ink;
    g.lineWidth = FM.line;
    g.stroke();
    arrow(g, x, y, me.forward.x, me.forward.z, P.highlight, FM.arrow);
  }
  return drawn;
}
