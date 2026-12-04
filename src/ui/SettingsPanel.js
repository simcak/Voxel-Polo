import { CONFIG } from '../config.js';
import { saveSettings } from '../core/settings.js';
import { formatPercent } from '../core/format.js';
import { skyAt } from '../render/Daylight.js';
import { flagIcon, pixelIcon } from './icons.js';
import { applyTheme } from './theme.js';
import { el, fmt } from './text.js';

const T = () => CONFIG.ui.settings;   // the texts of the page's language (read anew after a switch)
const R = CONFIG.ui.settingsRanges;
const Q = CONFIG.quality;
const P = CONFIG.palette;
const DAYTIME_ICONS = { cycle: 'cycle', morning: 'sunrise', noon: 'sun', evening: 'sunset', night: 'moon' };

/**
 * Buttons of which one is pressed: `items` [{ id, html, cls, style }] (`html` a string, or a function for a label in the
 * page's language), `isActive(id)`, `onPick(id)`, optionally `isDisabled(id)`.
 * Returns the function that redraws which one is pressed (and the labels).
 */
export function choiceGroup(container, items, isActive, onPick, sound = null, isDisabled = () => false) {
  const buttons = items.map((item) => {
    const b = el('button', { type: 'button', class: `choice ${item.cls ?? ''}`, style: item.style ?? {} });
    b.addEventListener('click', () => {
      onPick(item.id);
      sound?.();
      refresh();
    });
    container.append(b);
    return [item, b];
  });
  const refresh = () => buttons.forEach(([item, b]) => {
    const html = typeof item.html === 'function' ? item.html() : item.html;
    if (b.label !== html) b.innerHTML = b.label = html;
    b.setAttribute('aria-pressed', String(isActive(item.id)));
    b.disabled = isDisabled(item.id);
  });
  refresh();
  return refresh;
}

const span = (text, cls = '') => `<span class="${cls}">${text}</span>`;
const tile = (name, about) => `<strong>${name}</strong>${about ? `<small>${about}</small>` : ''}`;

/**
 * The settings of this browser in cards: mouse and sound, the graphics quality (what each level does, from its
 * numbers), the time of day (outside a match of the server, which has its own sky), colours and text size, the
 * language. One node, shown on the settings page of the menu and in the pause menu; built again in a new language.
 */
export class SettingsPanel {
  constructor(game) {
    this.game = game;
    this.node = el('div', { class: 'settings' });
    this.build();
  }

  /** Every card, in the language of the page. */
  build() {
    const s = this.game.settings;
    this.refreshers = [];
    this.daytimeCard = this.card('daytime', 'cycle', this.daytime(s));
    const column = (...cards) => el('div', { class: 'settings__column' }, ...cards);
    this.node.replaceChildren(
      column(this.card('graphics', 'screen', this.graphics(s)), this.daytimeCard),
      column(this.card('controls', 'mouse', this.controls(s)), this.card('look', 'brush', this.look(s)), this.card('language', 'globe', this.language(s))),
    );
  }

  card(id, icon, ...content) {
    const heading = el('h3', { class: 'settings__heading' });
    heading.innerHTML = `${pixelIcon(icon, 20)}<span>${T().groups[id]}</span>`;
    return el('section', { class: `settings__card settings__card--${id}` }, heading, ...content.flat());
  }

  /** A group of tiles, saved on every pick. */
  choices(cls, items, isActive, onPick) {
    const box = el('div', { class: `choices settings__tiles ${cls}` });
    this.refreshers.push(choiceGroup(box, items, isActive, (id) => {
      onPick(id);
      saveSettings(this.game.settings);
    }, () => this.game.sfx.play('click')));
    return box;
  }

  /** A slider with its value beside it. */
  range(label, value, apply, show, { min, max, step }) {
    const input = el('input', { type: 'range', min: String(min), max: String(max), step: String(step) });
    const output = el('output', { class: 'setting__value' });
    const update = () => {
      input.value = String(value());
      output.textContent = show(value());
    };
    input.addEventListener('input', () => {
      apply(Number(input.value));
      output.textContent = show(Number(input.value));
      saveSettings(this.game.settings);
    });
    this.refreshers.push(update);
    return el('label', { class: 'setting setting--range' }, el('span', {}, label), input, output);
  }

  controls(s) {
    const L = CONFIG.locale.current;
    const invert = el('input', { type: 'checkbox', class: 'switch' });
    invert.addEventListener('input', () => {
      s.invertY = invert.checked;
      saveSettings(s);
    });
    this.refreshers.push(() => (invert.checked = s.invertY));
    const share = ({ min, max }, v) => formatPercent((v - min) / (max - min), L, 0);
    return el('div', { class: 'settings__rows' },
      this.range(T().sensitivity, () => s.mouseSensitivity, (v) => (s.mouseSensitivity = v), (v) => share(R.sensitivity, v), R.sensitivity),
      el('label', { class: 'setting setting--check' }, el('span', {}, T().invert), invert),
      this.range(T().volume, () => s.volume, (v) => {
        s.volume = v;
        this.game.sfx.setVolume(v);
      }, (v) => formatPercent(v, L, 0), R.volume));
  }

  /** The levels as tiles (who each is for), and what the picked one does, read from its numbers. */
  graphics(s) {
    const levels = [{ id: 'auto', ...Q.auto }, ...Q.levels];
    const chips = el('div', { class: 'settings__chips' });
    const describe = () => {
      const C = T().chips;
      const level = Q.levels.find((l) => l.id === s.quality);
      const list = level ? this.chipsOf(level) : [fmt(C.now, { level: this.game.shownQuality?.name ?? '' })];
      chips.replaceChildren(...list.map((text) => el('span', { class: 'settings__chip' }, text)));
    };
    this.refreshers.push(describe);
    return [
      this.choices('settings__tiles--quality', levels.map((l) => ({ id: l.id, html: () => tile(l.name, l.about) })), (id) => s.quality === id, (id) => {
        s.quality = id;
        describe();
      }),
      chips,
    ];
  }

  /** What a quality level does: resolution, shadows, glow, smooth edges, view, fans, city details. */
  chipsOf(level) {
    const C = T().chips;
    const pct = (k) => Math.round(k * 100);
    return [
      fmt(C.scale, { n: pct(level.renderScale) }),
      level.shadows > 0 ? C.shadows : C.noShadows,
      level.bloom ? C.bloom : C.noBloom,
      ...(level.msaa > 0 ? [C.smooth] : []),
      fmt(C.view, { n: pct(level.viewFar) }),
      fmt(C.crowd, { n: pct(level.crowd) }),
      ...(level.cityDetail > 0 ? [C.city] : []),
    ];
  }

  /** Every time of day as a picture of its sky with the sun or the moon. */
  daytime(s) {
    const D = CONFIG.daylight;
    const items = Object.entries(D.modes).map(([id, mode]) => {
      const sky = skyAt(mode.at ?? mode.start);
      const style = id === 'cycle'
        ? { '--sky-a': skyAt(D.modes.morning.at).horizon, '--sky-b': skyAt(D.modes.night.at).top }
        : { '--sky-a': sky.horizon, '--sky-b': sky.top };
      return { id, cls: 'choice--sky', style, html: () => `${pixelIcon(DAYTIME_ICONS[id] ?? 'sun', 24)}${span(mode.name)}` };
    });
    this.daytimeNote = el('p', { class: 'setting__note' }, T().daytimeNet);
    return [this.choices('settings__tiles--sky', items, (id) => s.daytime === id, (id) => (s.daytime = id)), this.daytimeNote];
  }

  /** The colours as small previews of a panel, the text sizes as letters of that size. */
  look(s) {
    const theme = (id) => {
      const [a, b] = id === 'auto' ? [P.light, P.dark] : [P[id], P[id]];
      return { '--s1': a.surface, '--t1': a.text, '--s2': b.surface, '--t2': b.text };
    };
    const themes = this.choices('settings__tiles--theme', CONFIG.ui.themes.list.map((id) => ({
      id, cls: 'choice--theme', style: theme(id), html: () => `<span class="theme-sample" aria-hidden="true"><i>A</i><i>a</i></span>${span(T().themes[id])}`,
    })), (id) => s.theme === id, (id) => {
      s.theme = id;
      applyTheme(s);
    });
    const sizes = this.choices('settings__tiles--font', CONFIG.ui.fontScale.steps.map((k, i) => ({
      id: k, cls: 'choice--font',
      html: () => `<span class="font-sample" style="font-size:${Math.round(CONFIG.ui.fontSize.base * k * 1.25)}px" aria-hidden="true">Aa</span>${span(T().fontSizes[i] ?? '')}`,
    })), (k) => s.fontScale === k, (k) => {
      s.fontScale = k;
      applyTheme(s);
    });
    return [el('p', { class: 'settings__label' }, T().theme), themes, el('p', { class: 'settings__label' }, T().fontSize), sizes];
  }

  language(s) {
    return this.choices('settings__tiles--language', CONFIG.locale.available.map((id) => ({
      id, cls: 'choice--language', html: () => `${flagIcon(id, 22)}${span(T().languages[id])}`,
    })), (id) => s.locale === id, (id) => this.game.switchLocale(id));
  }

  /** Moves the one node into `container` (the menu or the pause screen) with today's values. */
  mountIn(container) {
    container.append(this.node);
    const net = this.game.inNetMatch; // a match of the server has one sky for everybody, the server's
    this.daytimeCard.querySelector('.settings__tiles').hidden = net;
    this.daytimeNote.hidden = !net;
    this.refresh();
  }

  refresh() {
    this.refreshers.forEach((fn) => fn());
  }
}
