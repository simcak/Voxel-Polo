import { CONFIG } from '../config.js';
import { DISTRICT_TIERS } from '../../shared/src/constants.js';
import { fitCanvas } from './CityMap.js';
import { focusFirst, trapFocus } from './dom.js';
import { pixelIcon } from './icons.js';
import { drawMap } from './mapDrawing.js';
import { el, fmt, keysFor } from './text.js';

const FM = CONFIG.fullMap;
const PO = CONFIG.poi;
const MC = CONFIG.ui.cityMap.colors;
const P = CONFIG.palette;
/** The colours of the map picture and its markers, explained under it (legend key → colour). */
const LEGEND = { town: MC.town, house: MC.house, landmark: MC.landmark, water: MC.water, arena: MC.arena, you: P.highlight, scooter: P.wood, players: P.marker };

/**
 * The map of the city (key M, a panel of the open world): the whole plan fitted to the screen, zoom with the wheel or
 * + and −, drag or arrows to move. Places by kind with chips that filter them, a legend of the colours, the price bands
 * of DISTRICT_TIERS (a chip, off at first), buildings up for auction, puzzles that move, the other players as dots and
 * you as an arrow. A quest can open it on its place (`open({ focus: { x, z } })`).
 */
export class FullMap {
  constructor(root, game) {
    this.game = game;
    this.node = root.querySelector('#fullmap');
    this.kinds = new Set(Object.keys(PO.kinds));
    this.zoom = FM.zoom.min;
    this.center = null;
    this.focus = null;
    this.tiers = false;
    this.drawn = [];
    this.build();
    game.registerPanel('map', this);
  }

  get T() {
    return CONFIG.ui.map;
  }

  build() {
    const T = this.T;
    this.title = el('h2', { class: 'sheet__title', id: 'fullmap-title' });
    const button = (icon, label, fn) => {
      const b = el('button', { type: 'button', class: 'ubtn ubtn--small', 'aria-label': label, title: label }, icon);
      b.addEventListener('click', fn);
      return b;
    };
    this.closeButton = button('×', T.close, () => this.game.closePanel());
    const tools = el('div', { class: 'fullmap__tools' },
      button('−', T.zoomOut, () => this.zoomBy(1 / FM.zoom.step)),
      button('+', T.zoomIn, () => this.zoomBy(FM.zoom.step)),
      button('◎', T.centre, () => this.recentre()),
      this.closeButton);
    this.canvas = el('canvas', { class: 'fullmap__canvas', role: 'img', 'aria-labelledby': 'fullmap-title', tabindex: '0' });
    this.tip = el('div', { class: 'fullmap__tip', hidden: '' });
    this.filters = el('div', { class: 'fullmap__filters', role: 'group', 'aria-label': T.filters });
    for (const [kind, k] of Object.entries(PO.kinds)) {
      const b = el('button', { type: 'button', class: 'chip', 'aria-pressed': 'true', style: { '--chip': k.color } });
      b.innerHTML = pixelIcon(k.icon, 16);
      b.append(el('span', {}, T.kinds[kind]));
      b.addEventListener('click', () => {
        if (this.kinds.has(kind)) this.kinds.delete(kind);
        else this.kinds.add(kind);
        b.setAttribute('aria-pressed', String(this.kinds.has(kind)));
      });
      this.filters.append(b);
    }
    const tierChip = el('button', { type: 'button', class: 'chip', 'aria-pressed': 'false', style: { '--chip': FM.tierColors[DISTRICT_TIERS[0].tier] } }, el('span', {}, T.tiers));
    const tiers = el('div', { class: 'fullmap__tiers', hidden: '' },
      ...DISTRICT_TIERS.map((t) => el('span', { class: 'tier', style: { '--tier': FM.tierColors[t.tier] } }, fmt(T.tier, { tier: t.tier }))),
      el('small', {}, T.tierHint));
    tierChip.addEventListener('click', () => {
      this.tiers = !this.tiers;
      tierChip.setAttribute('aria-pressed', String(this.tiers));
      tiers.hidden = !this.tiers;
    });
    this.filters.append(tierChip);
    const legend = el('div', { class: 'fullmap__tiers', role: 'list', 'aria-label': T.legendTitle },
      ...Object.entries(LEGEND).map(([key, colour]) => el('span', { class: 'tier', role: 'listitem', style: { '--tier': colour } }, T.legend[key])));
    this.hint = el('p', { class: 'field__hint' });
    this.sheet = el('div', { class: 'sheet fullmap', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'fullmap-title' },
      el('header', { class: 'fullmap__head' }, this.title, tools),
      el('div', { class: 'fullmap__body' }, this.canvas, this.tip),
      el('footer', { class: 'fullmap__foot' }, this.filters, legend, tiers, this.hint));
    this.node.append(this.sheet);
    this.bindPointer();
    this.sheet.addEventListener('keydown', (e) => this.onKey(e));
  }

  bindPointer() {
    const c = this.canvas;
    c.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.zoomBy(e.deltaY < 0 ? FM.zoom.step : 1 / FM.zoom.step);
    }, { passive: false });
    let drag = null;
    c.addEventListener('pointerdown', (e) => {
      drag = { x: e.clientX, y: e.clientY };
      c.setPointerCapture(e.pointerId);
    });
    c.addEventListener('pointerup', () => (drag = null));
    c.addEventListener('pointermove', (e) => {
      if (drag) {
        const s = this.scale();
        this.center = { x: this.center.x - (e.clientX - drag.x) / s, z: this.center.z - (e.clientY - drag.y) / s };
        drag = { x: e.clientX, y: e.clientY };
      }
      const rect = c.getBoundingClientRect();
      const hit = this.drawn.find((d) => Math.abs(d.x - (e.clientX - rect.left)) < FM.icon && Math.abs(d.y - (e.clientY - rect.top)) < FM.icon);
      this.tip.hidden = !hit;
      if (hit) {
        this.tip.textContent = hit.poi.kind === 'LOGIC' ? `${hit.poi.label} · ${this.T.moving}` : hit.poi.label;
        this.tip.style.transform = `translate(${hit.x + FM.icon}px, ${hit.y}px)`;
      }
    });
  }

  onKey(e) {
    const s = this.scale();
    const { width, height } = this.box;
    const dx = (width / s) * FM.pan;
    const dz = (height / s) * FM.pan;
    const moves = { ArrowLeft: [-dx, 0], ArrowRight: [dx, 0], ArrowUp: [0, -dz], ArrowDown: [0, dz] };
    if (moves[e.key]) {
      this.center = { x: this.center.x + moves[e.key][0], z: this.center.z + moves[e.key][1] };
      e.preventDefault();
    } else if (e.key === '+' || e.key === '=') this.zoomBy(FM.zoom.step);
    else if (e.key === '-') this.zoomBy(1 / FM.zoom.step);
  }

  /** The size of the map on screen (CSS pixels): it follows the window. */
  get box() {
    const r = this.canvas.parentElement.getBoundingClientRect();
    return { width: Math.max(1, Math.floor(r.width)), height: Math.max(1, Math.floor(r.height)) };
  }

  /** Pixels per metre: zoom 1 fits the whole map. */
  scale() {
    const b = this.game.ctx.pitch.region.bounds;
    const { width, height } = this.box;
    return Math.min(width / (2 * b.a), height / (2 * b.b)) * this.zoom;
  }

  zoomBy(factor) {
    this.zoom = Math.min(FM.zoom.max, Math.max(FM.zoom.min, this.zoom * factor));
  }

  recentre() {
    const p = this.game.ctx.player;
    const b = this.game.ctx.pitch.region.bounds;
    this.center = this.zoom > FM.zoom.min && p ? { x: p.pos.x, z: p.pos.z } : { x: b.x, z: b.z };
  }

  open(arg = {}) {
    const region = this.game.ctx.pitch.region;
    if (!region) return;
    this.title.textContent = fmt(this.T.title, { city: region.cfg.roam.city });
    this.hint.textContent = fmt(this.T.hint, { key: keysFor('map') });
    this.focus = arg.focus ?? null;
    this.zoom = this.focus ? FM.landmarkZoom : FM.zoom.min;
    this.node.hidden = false;
    this.center = this.focus ? { x: this.focus.x, z: this.focus.z } : null;
    if (!this.center) this.recentre();
    this.release = trapFocus(this.sheet);
    focusFirst(this.sheet);
    this.closeButton.focus({ preventScroll: true });
  }

  close() {
    this.node.hidden = true;
    this.release?.();
    this.tip.hidden = true;
  }

  /** Every frame while open. */
  update(time) {
    if (this.node.hidden) return;
    const { ctx, online, worldPlayers } = this.game;
    const region = ctx.pitch.region;
    const p = ctx.player;
    const world = online.stores.world.get();
    const mine = world.worldId === ctx.pitch.arena;
    const { width, height } = this.box;
    const g = fitCanvas(this.canvas, width, height);
    this.drawn = drawMap(g, { width, height, center: this.center, scale: this.scale(), zoom: this.zoom }, {
      region,
      worldId: ctx.pitch.arena,
      pois: mine ? world.pois : [],
      kinds: this.kinds,
      auctions: mine ? world.auctions : [],
      me: p && { pos: p.pos, forward: p.forward },
      scooter: p && p.mode !== 'fly' ? p.scooterPos : null,
      others: mine ? worldPlayers.positions() : [],
      focus: this.focus,
      tiers: this.tiers,
      time,
    });
  }
}
