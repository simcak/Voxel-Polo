import { CONFIG } from '../config.js';
import { formatPercent } from '../core/format.js';
import { saveSettings } from '../core/settings.js';
import { applyTheme } from './theme.js';
import { el } from './text.js';

const T = () => CONFIG.ui.settings;
const R = CONFIG.ui.settingsRanges;

/**
 * Buttons of which one is pressed: `items` [{ id, html, cls }], `isActive(id)`, `onPick(id)`, optionally `isDisabled(id)`.
 * Returns the function that redraws which one is pressed.
 */
export function choiceGroup(container, items, isActive, onPick, sound = null, isDisabled = () => false) {
  const buttons = items.map((item) => {
    const b = el('button', { type: 'button', class: `choice ${item.cls ?? ''}` });
    b.innerHTML = item.html;
    b.addEventListener('click', () => {
      onPick(item.id);
      sound?.();
      refresh();
    });
    container.append(b);
    return [item.id, b];
  });
  const refresh = () => buttons.forEach(([id, b]) => {
    b.setAttribute('aria-pressed', String(isActive(id)));
    b.disabled = isDisabled(id);
  });
  refresh();
  return refresh;
}

const span = (text) => `<span>${text}</span>`;

/**
 * The settings of this browser: mouse, volume, graphics, text size, colours, language and (outside a match of the
 * server, which has its own sky) the time of day. One node, shown in the main menu and in the pause menu.
 */
export class SettingsPanel {
  constructor(game) {
    this.game = game;
    const s = game.settings;
    const save = () => saveSettings(s);
    const click = () => game.sfx.play('click');
    this.refreshers = [];
    const row = (label, control, cls = 'setting') => el('label', { class: cls }, el('span', {}, label), control);
    const choices = (label, items, isActive, onPick) => {
      const box = el('div', { class: 'choices choices--level' });
      this.refreshers.push(choiceGroup(box, items, isActive, (id) => {
        onPick(id);
        save();
      }, click));
      return el('div', { class: 'setting setting--choices' }, el('span', {}, label), box);
    };
    const range = (value, apply, { min, max, step }) => {
      const input = el('input', { type: 'range', min: String(min), max: String(max), step: String(step) });
      input.addEventListener('input', () => {
        apply(Number(input.value));
        save();
      });
      this.refreshers.push(() => (input.value = String(value())));
      return input;
    };
    const invert = el('input', { type: 'checkbox' });
    invert.addEventListener('input', () => {
      s.invertY = invert.checked;
      save();
    });
    this.refreshers.push(() => (invert.checked = s.invertY));
    const Q = CONFIG.quality;
    const locale = CONFIG.locale.current;
    const levels = [{ id: 'auto', ...Q.auto }, ...Q.levels];
    const about = el('p', { class: 'setting__note' });
    const describe = () => (about.textContent = levels.find((l) => l.id === s.quality)?.about ?? '');
    this.refreshers.push(describe);
    this.daytime = choices(T().daytime, Object.entries(CONFIG.daylight.modes).map(([id, m]) => ({ id, html: span(m.name) })), (id) => s.daytime === id, (id) => (s.daytime = id));
    this.node = el('div', { class: 'settings' },
      row(T().sensitivity, range(() => s.mouseSensitivity, (v) => (s.mouseSensitivity = v), R.sensitivity)),
      row(T().invert, invert, 'setting setting--check'),
      row(T().volume, range(() => s.volume, (v) => {
        s.volume = v;
        game.sfx.setVolume(v);
      }, R.volume)),
      choices(T().quality, levels.map((l) => ({ id: l.id, html: span(l.name) })), (id) => s.quality === id, (id) => {
        s.quality = id;
        describe();
      }),
      about,
      this.daytime,
      choices(T().fontSize, CONFIG.ui.fontScale.steps.map((k) => ({ id: k, html: span(formatPercent(k, locale, 0)) })), (k) => s.fontScale === k, (k) => {
        s.fontScale = k;
        applyTheme(s);
      }),
      choices(T().theme, CONFIG.ui.themes.list.map((id) => ({ id, html: span(T().themes[id]) })), (id) => s.theme === id, (id) => {
        s.theme = id;
        applyTheme(s);
      }),
      choices(T().language, CONFIG.locale.available.map((id) => ({ id, html: span(T().languages[id]) })), (id) => s.locale === id, (id) => game.switchLocale(id)),
      el('p', { class: 'setting__note' }, T().languageNote));
  }

  /** Moves the one node into `container` (the menu or the pause screen) with today's values. */
  mountIn(container) {
    container.append(this.node);
    this.daytime.hidden = this.game.inNetMatch; // a match of the server has one sky for everybody, the server's
    this.refreshers.forEach((fn) => fn());
  }
}
