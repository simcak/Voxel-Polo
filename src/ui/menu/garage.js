// The garage, step by step like in Mario Kart: the paint (a skin), a part for every slot (garage.slots), then Ready.
// Each step is a grid of big tiles, each with a picture of your scooter as it would be. Hovering or focusing a tile
// shows it on the big turning scooter, and the stats change ahead of time (what you would gain or lose). Picking a
// tile keeps it and goes on to the next step. Back, or Esc, goes a step back; from the first step, home.
// A part of Menus (ui/Menus.js adds these members to its prototype).

import { CONFIG } from '../../config.js';
import { SKIN_IDS, kitOf, skinOf } from '../../rules/kits.js';
import { pipsOf } from '../../rules/gear.js';
import { ScooterPreview } from '../../render/ScooterPreview.js';
import { el, fmt } from '../text.js';

const GA = CONFIG.garage;
const GT = CONFIG.ui.garage;
const STEPS = ['skin', ...GA.slots, 'ready'];
const ARROWS = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

/** "+2 Speed" chips of a part's pips. */
const chips = (pips) => Object.entries(pips).map(([stat, n]) =>
  el('span', { class: n > 0 ? 'chip' : 'chip chip--down' }, `${n > 0 ? '+' : '−'}${Math.abs(n)} ${GT.stats[stat]}`));

/** Whether the bar cell at `offset` (−max … +max, 0 is stock) is lit for `pips`. */
const lit = (offset, pips) => offset === 0 || (pips > 0 && offset > 0 && offset <= pips) || (pips < 0 && offset < 0 && offset >= pips);

export const garagePart = {
  buildGarage() {
    const $ = this.$;
    this.preview = new ScooterPreview($('[data-garage-preview]'));
    this.garageStep = 0;
    $('[data-garage-prev]').addEventListener('click', () => this.garageGo(this.garageStep - 1));
    $('[data-garage-next]').addEventListener('click', () => this.garageGo(this.garageStep + 1));
    this.stepButtons = STEPS.map((step, i) => el('button', { type: 'button', class: 'garage__step', onclick: () => this.garageGo(i) }));
    this.retextGarage();
    $('[data-garage-steps]').replaceChildren(...this.stepButtons.map((b) => el('li', {}, b)));
    const tiles = $('[data-garage-tiles]');
    tiles.addEventListener('keydown', (e) => this.tileKeys(e));
    tiles.addEventListener('mouseleave', () => this.garageShow(null));
    $('[data-garage]').addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || this.garageStep === 0) return; // on the first step Esc goes home (Menus)
      e.stopPropagation();
      this.garageGo(this.garageStep - 1);
    });
  },

  /** The names of the steps, in the language of the page. */
  retextGarage() {
    this.stepButtons.forEach((b, i) => (b.textContent = `${i + 1} ${GT.steps[STEPS[i]]}`));
  },

  openGarage() {
    this.garageGo(0, false);
  },

  closeGarage() {
    this.preview.stop();
  },

  /** Goes to step `i`; before the first one or past Ready: home. `focus`: the picked tile (or Done) gets the focus. */
  garageGo(i, focus = true) {
    if (i < 0 || i >= STEPS.length) {
      this.setMode('home');
      return;
    }
    const $ = this.$;
    this.garageStep = i;
    const step = STEPS[i];
    this.stepButtons.forEach((b, k) => {
      b.classList.toggle('is-done', k < i);
      if (k === i) b.setAttribute('aria-current', 'step');
      else b.removeAttribute('aria-current');
    });
    $('[data-garage-prev]').textContent = GT.back;
    $('[data-garage-next]').textContent = step === 'ready' ? GT.done : GT.next;
    this.garageShow(null);
    this.renderTiles(step);
    if (focus) ($('[data-garage-tiles] .tile[tabindex="0"]') ?? $('[data-garage-next]')).focus({ preventScroll: true });
  },

  /** The tiles of a step: { id, name, about, pips?, skinId, gear } (the look the scooter would have). */
  stepItems(step) {
    const s = this.settings;
    if (step === 'skin') return SKIN_IDS.map((id) => ({ id, name: skinOf(id)?.name ?? GT.teamSkin, about: GT.skinAbout, skinId: id, gear: s.gear }));
    return Object.entries(GA.parts[step] ?? {}).map(([id, part]) => ({ id, name: part.name, about: part.about, pips: part.pips, skinId: s.skinId, gear: { ...s.gear, [step]: id } }));
  },

  picked(step) {
    return step === 'skin' ? this.settings.skinId : this.settings.gear[step];
  },

  renderTiles(step) {
    const s = this.settings;
    const box = this.$('[data-garage-tiles]');
    if (step === 'ready') {
      const rows = [['skin', skinOf(s.skinId)?.name ?? GT.teamSkin], ...GA.slots.map((slot) => [slot, GA.parts[slot][s.gear[slot]].name])];
      box.replaceChildren(el('dl', { class: 'garage__summary' }, ...rows.flatMap(([k, v]) => [el('dt', {}, GT.steps[k]), el('dd', {}, v)])));
      return;
    }
    const picked = this.picked(step);
    box.replaceChildren(...this.stepItems(step).map((item) => {
      const on = item.id === picked;
      const kit = skinOf(item.skinId) ?? kitOf(s.team, s.role);
      return el('button', {
        type: 'button', class: 'tile', 'aria-pressed': String(on), tabindex: on ? '0' : '-1',
        onmouseenter: () => this.garageShow(item), onfocus: () => this.garageShow(item), onclick: () => this.garagePick(step, item.id),
      },
      el('span', { class: 'tile__pic' }, this.preview.thumbnail({ kit, team: s.team, loadout: item.gear }, GA.preview.views[step])),
      el('strong', { class: 'tile__name' }, item.name),
      item.pips ? el('span', { class: 'tile__chips' }, ...chips(item.pips)) : null);
    }));
  },

  garagePick(step, id) {
    const s = this.settings;
    if (step === 'skin') s.skinId = id;
    else s.gear[step] = id;
    this.game.profileChanged();
    this.game.sfx.play('click');
    this.garageGo(this.garageStep + 1);
  },

  /** Arrow keys move between the tiles (one of them is in the Tab order: the picked one, or the last one visited). */
  tileKeys(e) {
    const tiles = [...this.$('[data-garage-tiles]').querySelectorAll('.tile')];
    const i = tiles.indexOf(document.activeElement);
    const move = ARROWS[e.key];
    if (i < 0 || !move) return;
    e.preventDefault();
    const next = tiles[(i + move + tiles.length) % tiles.length];
    tiles.forEach((t) => (t.tabIndex = t === next ? 0 : -1));
    next.focus();
  },

  /** The big scooter, its name and the stats as `item` (a tile; null: what is picked) would make them. */
  garageShow(item) {
    const s = this.settings;
    const step = STEPS[this.garageStep];
    const shown = item ?? this.stepItems(step).find((it) => it.id === this.picked(step)) ?? null;
    const gear = shown?.gear ?? s.gear;
    this.preview.show({ team: s.team, role: s.role, skin: skinOf(shown?.skinId ?? s.skinId), loadout: gear });
    this.$('[data-garage-name]').textContent = shown?.name ?? GT.readyTitle;
    this.$('[data-garage-about]').textContent = shown?.about ?? GT.note;
    this.renderStats(pipsOf(s.gear), pipsOf(gear));
  },

  /** Stat bars round the stock middle: what is picked (`now`), and what a tile would gain or lose (`next`). */
  renderStats(now, next) {
    const cells = 2 * GA.maxPips + 1;
    this.$('[data-garage-stats]').replaceChildren(...GA.stats.map((stat) => {
      const bar = el('span', { class: 'stat__bar', role: 'img', 'aria-label': fmt(GT.statValue, { n: next[stat] }) });
      for (let i = 0; i < cells; i++) {
        const offset = i - GA.maxPips;
        const [was, will] = [lit(offset, now[stat]), lit(offset, next[stat])];
        const good = offset > 0 ? will : !will; // a plus cell lit, or a minus cell gone out
        const change = was === will ? '' : good ? 'is-gain' : 'is-loss';
        const state = will ? (offset > 0 ? 'is-up' : offset < 0 ? 'is-down' : 'is-on') : '';
        bar.append(el('i', { class: `${state} ${change}`.trim() }));
      }
      return el('tr', {}, el('th', {}, GT.stats[stat]), el('td', {}, bar));
    }));
  },
};
