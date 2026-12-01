import { CONFIG } from '../config.js';
import { saveSettings } from '../core/settings.js';
import { TEAM_IDS } from '../world/Pitch.js';
import { pixelIcon } from './icons.js';
import { SettingsPanel, choiceGroup } from './SettingsPanel.js';
import { el, fmt, guideVars, keysFor, teamName } from './text.js';

const TX = CONFIG.ui.texts;
const MENU = CONFIG.ui.menu;
const END = CONFIG.ui.end;

/**
 * The main menu (the modes SOLO, LAN and ONLINE, then the page of one; the settings, how to play), the pause screen and
 * the end-of-match screen. Bots play behind the menu: the SOLO match picked.
 */
export class Menus {
  constructor(root, game) {
    this.game = game;
    this.settings = game.settings;
    this.$ = (s) => root.querySelector(s);
    this.screens = { menu: this.$('#menu'), pause: this.$('#pause'), end: this.$('#end') };
    this.settingsPanel = new SettingsPanel(game);
    this.refreshers = [];
    this.mode = 'home';
    this.buildMenu();
    this.buildSolo();
    this.buildPause();
    this.buildEnd();
    this.buildHelp();
    this.buildGuides();
  }

  show(name) {
    for (const [key, node] of Object.entries(this.screens)) node.hidden = key !== name;
    const home = { menu: '[data-menu-settings]', pause: '[data-pause-settings]' }[name];
    if (home) this.settingsPanel.mountIn(this.$(home));
    this.screens[name]?.querySelector('[data-autofocus]:not([hidden])')?.focus({ preventScroll: true });
  }

  hideAll() {
    for (const node of Object.values(this.screens)) node.hidden = true;
  }

  /** A group of choice buttons that also redraws when the menu changes page. */
  choices(container, items, isActive, onPick, isDisabled) {
    const refresh = choiceGroup(container, items, isActive, onPick, () => this.game.sfx.play('click'), isDisabled);
    this.refreshers.push(refresh);
    return refresh;
  }

  refreshChoices() {
    this.refreshers.forEach((fn) => fn());
  }

  // ── Home and pages ───────────────────────────────────────────────────────

  buildMenu() {
    const $ = this.$;
    $('[data-title]').textContent = CONFIG.meta.title;
    $('[data-tagline]').textContent = CONFIG.meta.tagline;
    for (const b of this.screens.menu.querySelectorAll('[data-mode]')) {
      b.addEventListener('click', () => {
        this.game.sfx.play('click');
        this.setMode(b.dataset.mode);
      });
    }
    const server = !!this.game.net;
    for (const mode of ['lan', 'online']) {
      $(`[data-mode="${mode}"]`).disabled = !server;
      if (!server) $(`[data-${mode}-sub]`).textContent = MENU.serverOff;
    }
    $('[data-back]').addEventListener('click', () => {
      this.game.sfx.play('click');
      this.setMode('home');
    });
    this.screens.menu.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.mode !== 'home' && e.target.tagName !== 'INPUT') this.setMode('home');
    });
    this.updatePage();
  }

  /** Switches the main menu between the mode picker ('home') and the page of a mode. */
  setMode(mode) {
    if (mode === this.mode) return;
    const $ = this.$;
    this.mode = mode;
    $('[data-page-title]').textContent = MENU[`${mode}Title`] ?? '';
    this.refreshChoices();
    this.updatePage();
    const first = mode === 'home' ? $('[data-mode]') : $('[data-back]');
    first.focus({ preventScroll: true });
    this.screens.menu.querySelector('.menu').scrollTop = 0;
  }

  /** Shows what belongs to the current page: `data-show` lists the pages a node is on. */
  updatePage() {
    for (const node of this.screens.menu.querySelectorAll('[data-show]')) {
      node.hidden = !node.dataset.show.split(' ').includes(this.mode);
    }
  }

  /** A choice changed what plays behind the menu: the new colours, arena or size. */
  showBehind() {
    saveSettings(this.settings);
    if (this.game.ui === 'menu') this.game.startDemo();
  }

  /** The SOLO page: your team, the rival, your role, the bots, the arena, the pitch; Play. */
  buildSolo() {
    const $ = this.$;
    const s = this.settings;
    const teamItems = TEAM_IDS.map((id) => ({
      id,
      cls: 'choice--team',
      html: `<span class="crest" style="--team:${CONFIG.teams[id].color}">${pixelIcon(CONFIG.teams[id].crest, 20)}</span><span>${teamName(id)}</span>`,
    }));
    this.choices($('[data-team-choices]'), teamItems, (id) => s.team === id, (id) => {
      if (s.rival === id) s.rival = s.team; // swap
      s.team = id;
      this.refreshChoices();
      this.showBehind();
    });
    this.choices($('[data-rival-choices]'), teamItems, (id) => s.rival === id, (id) => {
      s.rival = id;
      this.showBehind();
    }, (id) => id === s.team);
    this.choices($('[data-role-choices]'), this.roleItems(), (id) => s.role === id, (id) => {
      s.role = id;
      saveSettings(s);
    });
    this.choices($('[data-level-choices]'), this.levelItems(), (id) => s.difficulty === id, (id) => {
      s.difficulty = id;
      saveSettings(s);
    });
    this.choices($('[data-arena-choices]'), this.arenaItems(), (id) => s.arena === id, (id) => {
      s.arena = id;
      this.showBehind();
    });
    this.choices($('[data-size-choices]'), this.sizeItems(), (id) => s.pitchSize === id, (id) => {
      s.pitchSize = id;
      this.showBehind();
    });
    $('[data-play]').addEventListener('click', () => this.game.startSolo());
  }

  roleItems() {
    return Object.entries(CONFIG.roles).map(([id, role]) => ({
      id,
      cls: 'choice--role',
      html: `${pixelIcon(role.icon, 32)}<span class="choice__text"><strong>${role.name}</strong><small>${role.blurb}</small></span>`,
    }));
  }

  levelItems() {
    return Object.entries(CONFIG.ai.levels).map(([id, level]) => ({ id, cls: 'choice--level', html: `<span>${level.name ?? id}</span>` }));
  }

  arenaItems() {
    return Object.entries(CONFIG.arenas).map(([id, arena]) => ({ id, cls: 'choice--level', html: `<span>${arena.name}</span>` }));
  }

  sizeItems() {
    return CONFIG.pitch.sizes.map((size) => ({ id: size.id, cls: 'choice--level', html: `<span>${size.name}</span>` }));
  }

  /** Focuses the first thing of the menu page. */
  focusMenu() {
    if (this.screens.menu.hidden) return;
    (this.mode === 'home' ? this.$('[data-mode]') : this.$('[data-back]')).focus({ preventScroll: true });
  }

  // ── Pause, end, help ─────────────────────────────────────────────────────

  buildPause() {
    this.$('[data-resume]').addEventListener('click', () => this.game.resume());
    this.$('[data-quit]').addEventListener('click', () => this.game.quitToMenu());
  }

  /** The pause screen with the guide of the role played. */
  showPause() {
    const role = this.game.ctx.player?.role;
    const guide = !!CONFIG.roles[role];
    this.$('[data-guide-box]').hidden = !guide;
    if (guide) {
      this.$('[data-guide-title]').textContent = fmt(TX.guideTitle, { role: CONFIG.roles[role].name });
      this.$('[data-guide]').replaceChildren(this.guide(role, false));
    }
    this.show('pause');
  }

  buildEnd() {
    const $ = this.$;
    $('[data-again]').addEventListener('click', () => this.game.playAgain());
    $('[data-change]').addEventListener('click', () => this.game.changeTeamRole());
  }

  showEnd(match, player) {
    const $ = this.$;
    const [a, b] = match.teams;
    const titleEl = $('[data-end-title]');
    titleEl.textContent = match.winner ? fmt(TX.win, { team: teamName(match.winner).toUpperCase() }) : TX.draw;
    titleEl.style.setProperty('--team', match.winner ? CONFIG.teams[match.winner].color : CONFIG.palette.ink);
    $('[data-end-reason]').textContent = match.reason === 'target'
      ? fmt(TX.targetReached, { team: teamName(match.winner), points: CONFIG.match.targetScore })
      : TX.timeUp;
    $('[data-end-score]').replaceChildren(
      el('span', { style: { color: CONFIG.teams[a].shade } }, `${teamName(a)} ${match.score[a]}`),
      el('span', { class: 'final__dash' }, '–'),
      el('span', { style: { color: CONFIG.teams[b].shade } }, `${match.score[b]} ${teamName(b)}`),
    );
    const st = player?.stats;
    const S = END.stats;
    const rows = st
      ? [
          [S.goals, st.goals ? fmt(END.goalsValue, st) : 0],
          [S.passes, st.passes],
          [S.steals, st.steals],
          [S.saves, st.saves],
          [S.loaded, st.loaded],
          [S.hits, st.fired ? fmt(END.hitsValue, st) : 0],
          [S.hit, st.hit],
          [S.tricks, st.tricks],
          [S.falls, st.falls],
          [S.typing, st.typed ? fmt(END.typingValue, { quality: Math.round((st.typedQuality / st.typed) * 100), typed: st.typed }) : END.none],
        ]
      : [];
    $('[data-end-stats]').replaceChildren(...rows.map(([k, v]) => el('tr', {}, el('th', {}, k), el('td', {}, String(v)))));
    this.show('end');
  }

  buildHelp() {
    const vars = guideVars();
    const rows = CONFIG.ui.controlHelp
      .filter(([action]) => keysFor(action))
      .map(([action, text]) => el('tr', {}, el('th', {}, keysFor(action)), el('td', {}, fmt(text, vars))));
    for (const table of document.querySelectorAll('[data-help]')) table.replaceChildren(...rows.map((r) => r.cloneNode(true)));
  }

  /** How to play one role (CONFIG.ui.guides), with the keys and numbers of this config. */
  guide(role, title = true) {
    const vars = guideVars();
    const box = el('div', { class: 'guide' });
    if (title) box.append(el('h3', { class: 'guide__title' }, CONFIG.roles[role].name));
    box.append(el('ul', {}, ...(CONFIG.ui.guides[role] ?? []).map((line) => el('li', {}, fmt(line, vars)))));
    return box;
  }

  /** The menu's How to play: the goal of the match, how it plays and a guide for every role. */
  buildGuides() {
    const vars = guideVars();
    this.$('[data-howto-intro]').textContent = fmt(TX.howtoIntro, vars);
    this.$('[data-howto]').replaceChildren(...CONFIG.ui.howto.map((text) => el('p', {}, fmt(text, vars))));
    this.$('[data-guides]').replaceChildren(...Object.keys(CONFIG.roles).map((role) => this.guide(role)));
  }
}
