import { CONFIG } from '../config.js';
import { saveSettings } from '../core/settings.js';
import { TEAM_IDS } from '../world/Pitch.js';
import { pixelIcon } from './icons.js';
import { el, fmt, keysFor, teamName } from './text.js';

const TX = CONFIG.ui.texts;

/** Main menu, pause screen with settings, and the end-of-match screen. */
export class Menus {
  constructor(root, game) {
    this.game = game;
    this.settings = game.settings;
    const $ = (s) => root.querySelector(s);
    this.$ = $;
    this.screens = { menu: $('#menu'), pause: $('#pause'), end: $('#end') };
    this.buildMenu();
    this.buildPause();
    this.buildHelp();
    $('[data-again]').addEventListener('click', () => game.startMatch());
    $('[data-menu]').addEventListener('click', () => game.quitToMenu());
  }

  show(name) {
    for (const [key, node] of Object.entries(this.screens)) node.hidden = key !== name;
    this.screens[name]?.querySelector('[data-autofocus]')?.focus({ preventScroll: true });
  }

  hideAll() {
    for (const node of Object.values(this.screens)) node.hidden = true;
  }

  choiceGroup(container, items, isActive, onPick) {
    const buttons = items.map((item) => {
      const b = el('button', { type: 'button', class: `choice ${item.cls ?? ''}` });
      b.innerHTML = item.html;
      b.addEventListener('click', () => {
        onPick(item.id);
        this.game.sfx.play('click');
        refresh();
      });
      container.append(b);
      return [item.id, b];
    });
    const refresh = () => buttons.forEach(([id, b]) => b.setAttribute('aria-pressed', String(isActive(id))));
    refresh();
  }

  buildMenu() {
    const s = this.settings;
    const $ = this.$;
    $('[data-title]').textContent = CONFIG.meta.title;
    $('[data-tagline]').textContent = CONFIG.meta.tagline;

    this.choiceGroup(
      $('[data-team-choices]'),
      TEAM_IDS.map((id) => ({
        id,
        cls: 'choice--team',
        html: `<span class="swatch" style="--team:${CONFIG.teams[id].color}"></span><span>${teamName(id)}</span>`,
      })),
      (id) => s.team === id,
      (id) => (s.team = id),
    );

    this.choiceGroup(
      $('[data-role-choices]'),
      Object.entries(CONFIG.roles).map(([id, role]) => ({
        id,
        cls: 'choice--role',
        html: `${pixelIcon(role.icon, 32)}<span class="choice__text"><strong>${role.name}</strong><small>${role.blurb}</small></span>`,
      })),
      (id) => s.role === id,
      (id) => (s.role = id),
    );

    this.choiceGroup(
      $('[data-level-choices]'),
      Object.keys(CONFIG.ai.levels).map((id) => ({ id, cls: 'choice--level', html: `<span>${CONFIG.ai.levels[id].name ?? id}</span>` })),
      (id) => s.difficulty === id,
      (id) => (s.difficulty = id),
    );

    this.choiceGroup(
      $('[data-size-choices]'),
      CONFIG.pitch.sizes.map((size) => ({ id: size.id, cls: 'choice--level', html: `<span>${size.name}</span>` })),
      (id) => s.pitchSize === id,
      (id) => {
        s.pitchSize = id;
        saveSettings(s);
        if (this.game.phase === 'menu') this.game.setupMatch(null); // show the new size behind the menu
      },
    );

    $('[data-play]').addEventListener('click', () => this.game.startMatch());
  }

  buildPause() {
    const s = this.settings;
    const $ = this.$;
    const bind = (id, read, apply) => {
      const input = $(id);
      const sync = () => (input.type === 'checkbox' ? (input.checked = read()) : (input.value = read()));
      input.addEventListener('input', () => {
        apply(input.type === 'checkbox' ? input.checked : Number(input.value));
        saveSettings(s);
      });
      return sync;
    };
    this.syncers = [
      bind('#set-sens', () => s.mouseSensitivity, (v) => (s.mouseSensitivity = v)),
      bind('#set-invert', () => s.invertY, (v) => (s.invertY = v)),
      bind('#set-pixel', () => s.pixelSize, (v) => {
        s.pixelSize = v;
        this.game.renderer.setPixelSize(v);
      }),
      bind('#set-volume', () => s.volume, (v) => {
        s.volume = v;
        this.game.sfx.setVolume(v);
      }),
    ];
    $('[data-resume]').addEventListener('click', () => this.game.resume());
    $('[data-quit]').addEventListener('click', () => this.game.quitToMenu());
  }

  buildHelp() {
    const rows = CONFIG.ui.controlHelp
      .filter(([action]) => keysFor(action))
      .map(([action, text]) => el('tr', {}, el('th', {}, keysFor(action)), el('td', {}, text)));
    for (const table of document.querySelectorAll('[data-help]')) table.replaceChildren(...rows.map((r) => r.cloneNode(true)));
  }

  showPause() {
    this.syncers.forEach((sync) => sync());
    this.show('pause');
  }

  showEnd(match, player) {
    const $ = this.$;
    const [a, b] = TEAM_IDS;
    const title = match.winner ? fmt(TX.win, { team: teamName(match.winner).toUpperCase() }) : TX.draw;
    const titleEl = $('[data-end-title]');
    titleEl.textContent = title;
    titleEl.style.setProperty('--team', match.winner ? CONFIG.teams[match.winner].color : CONFIG.palette.ink);
    $('[data-end-reason]').textContent = match.catcher
      ? fmt(TX.glintCaught, { name: match.catcher.isPlayer ? match.catcher.name : `${match.catcher.name} (${teamName(match.catcher.team)})` })
      : TX.timeUp;
    $('[data-end-score]').replaceChildren(
      el('span', { style: { color: CONFIG.teams[a].shade } }, `${teamName(a)} ${match.score[a]}`),
      el('span', { class: 'final__dash' }, '–'),
      el('span', { style: { color: CONFIG.teams[b].shade } }, `${match.score[b]} ${teamName(b)}`),
    );

    const st = player?.stats;
    const rows = st
      ? [
          ['Goals', st.goals ? `${st.goals} (${st.points} pts)` : 0],
          ['Completed passes', st.passes],
          ['Comets knocked loose', st.steals],
          ['Saves', st.saves],
          ['Stinger hits dealt', st.hits],
          ['Times stung', st.stung],
          ['Tricks', st.tricks],
          ['Falls off the broom', st.falls],
          ['Typing quality', st.typed ? `${Math.round((st.typedQuality / st.typed) * 100)}% avg · ${st.typed} typed` : '–'],
        ]
      : [];
    $('[data-end-stats]').replaceChildren(...rows.map(([k, v]) => el('tr', {}, el('th', {}, k), el('td', {}, String(v)))));
    this.show('end');
  }
}
