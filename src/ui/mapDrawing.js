import { CONFIG } from '../config.js';
import { DISTRICT_TIERS } from '../../shared/src/constants.js';
import { houseIndex } from '../world/Pois.js';
import { arrow, cityPicture } from './CityMap.js';
import { iconArt } from './icons.js';

const FM = CONFIG.fullMap;
const PO = CONFIG.poi;
const P = CONFIG.palette;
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

function label(g, text, x, y, font) {
  g.font = font;
  g.lineWidth = FM.highlightLine;
  g.strokeStyle = P.paper;
  g.fillStyle = P.ink;
  g.strokeText(text, x, y);
  g.fillText(text, x, y);
}

/**
 * Draws the city map into a 2D context.
 *   view: { width, height, center: { x, z }, scale: pixels per metre, zoom }
 *   data: { region, worldId, pois, kinds: Set of the kinds shown, auctions, me: { pos, forward, color }, others: [pos],
 *           focus: { x, z } | null, tiers: boolean, time, font }
 * Returns the places as drawn [{ poi, x, y }] (for hovering).
 */
export function drawMap(g, view, data) {
  const { width, height, center, scale, zoom } = view;
  const { region, worldId, pois, kinds, auctions, me, others, focus, tiers, time, font } = data;
  const { map, origin } = cityPicture(region);
  g.imageSmoothingEnabled = false;
  g.fillStyle = region.cfg.terrain.colors.floor; // the land beyond the edge of the map
  g.fillRect(0, 0, width, height);
  const srcW = (width / scale) * PICTURE_PX;
  const srcH = (height / scale) * PICTURE_PX;
  g.drawImage(map, (center.x - origin[0]) * PICTURE_PX - srcW / 2, (center.z - origin[1]) * PICTURE_PX - srcH / 2, srcW, srcH, 0, 0, width, height);
  const at = (x, z) => [width / 2 + (x - center.x) * scale, height / 2 + (z - center.z) * scale];

  // Price bands round the arena (nearer is dearer).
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

  // Names of the landmarks when zoomed in.
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  if (zoom >= FM.landmarkZoom) for (const l of region.plan.labels) if (l.id) label(g, l.name, ...at(l.x, l.z), font);

  // The places.
  const drawn = [];
  g.textAlign = 'left';
  for (const poi of pois) {
    if (!kinds.has(poi.kind)) continue;
    const [x, y] = at(poi.position.x, poi.position.z);
    if (x < -FM.icon || y < -FM.icon || x > width + FM.icon || y > height + FM.icon) continue;
    g.fillStyle = PO.kinds[poi.kind].color;
    g.fillRect(x - FM.icon / 2 - pad, y - FM.icon / 2 - pad, FM.icon + 2 * pad, FM.icon + 2 * pad);
    drawIcon(g, PO.kinds[poi.kind].icon, x, y, FM.icon);
    if (zoom >= FM.landmarkZoom || poi.kind === 'ARENA') label(g, poi.label, x + FM.icon / 2 + FM.labelGap, y, font);
    drawn.push({ poi, x, y });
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

  // Players: the others as dots, you as an arrow.
  for (const pos of others ?? []) {
    const [x, y] = at(pos.x, pos.z);
    g.fillStyle = P.ink;
    g.fillRect(x - FM.playerDot / 2 - 1, y - FM.playerDot / 2 - 1, FM.playerDot + 2, FM.playerDot + 2);
    g.fillStyle = P.marker;
    g.fillRect(x - FM.playerDot / 2, y - FM.playerDot / 2, FM.playerDot, FM.playerDot);
  }
  if (me) arrow(g, ...at(me.pos.x, me.pos.z), me.forward.x, me.forward.z, me.color, FM.arrow);
  return drawn;
}
