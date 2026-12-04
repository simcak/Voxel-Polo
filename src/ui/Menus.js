import { CONFIG } from '../config.js';
import { SettingsPanel, choiceGroup } from './SettingsPanel.js';
import { el, fmt, guideVars, keysFor } from './text.js';
import { endPart } from './menu/end.js';
import { garagePart } from './menu/garage.js';
import { lanPart } from './menu/lan.js';
import { onlinePart } from './menu/online.js';
import { soloPart } from './menu/solo.js';
import { watchFlyCode } from './secretCode.js';

const TX = CONFIG.ui.texts;
const MENU = CONFIG.ui.menu;
const WIDE = ['garage', 'settings']; // pages that spread out

/**
 * The main menu (the modes SOLO, LAN and ONLINE, then the page of one; the settings, how to play), the pause screen and
 * the end-of-match screen. Bots play behind the menu: the SOLO match picked. The pages live in ui/menu/.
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
    this.buildLan();
    this.buildOnline();
    this.buildGarage();
    this.buildPause();
    this.buildEnd();
    this.buildHelp();
    this.buildGuides();
    watchFlyCode(game);
  }

  show(name) {
    for (const [key, node] of Object.entries(this.screens)) node.hidden = key !== name;
    const home = { menu: '[data-menu-settings]', pause: '[data-pause-settings]' }[name];
    if (home) this.settingsPanel.mountIn(this.$(home));
    this.shown = name;
    if (name === 'menu') {
      this.renderNet();
      this.focusMenu(); // the page of a mode hides the mode buttons, so not the first [data-autofocus]
    } else {
      this.screens[name]?.querySelector('[data-autofocus]:not([hidden])')?.focus({ preventScroll: true });
    }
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
    this.fillMenu();
    for (const b of this.screens.menu.querySelectorAll('[data-mode]')) {
      b.addEventListener('click', () => {
        this.game.sfx.play('click');
        this.setMode(b.dataset.mode);
      });
    }
    $('[data-back]').addEventListener('click', () => {
      this.game.sfx.play('click');
      this.setMode('home');
    });
    this.screens.menu.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.mode !== 'home' && e.target.tagName !== 'INPUT') this.setMode('home');
    });
    const name = $('[data-net-name]');
    name.maxLength = CONFIG.names.maxLength;
    name.value = this.settings.name;
    name.addEventListener('change', () => {
      this.game.rename(name.value);
      name.value = this.settings.name;
    });
    name.addEventListener('keydown', (e) => e.stopPropagation()); // typing a name is not flying
    this.updatePage();
  }

  /** The texts of the main menu the page cannot fill by itself (data-text): the title, LAN and ONLINE without a server. */
  fillMenu() {
    const $ = this.$;
    $('[data-title]').textContent = CONFIG.meta.title;
    $('[data-tagline]').textContent = CONFIG.meta.tagline;
    const server = !!this.game.net;
    for (const mode of ['lan', 'online']) {
      $(`[data-mode="${mode}"]`).disabled = !server;
      if (!server) $(`[data-${mode}-sub]`).textContent = this.game.netSource.kind === 'web' ? MENU.webOff : MENU.serverOff;
    }
    $('[data-page-title]').textContent = MENU[`${this.mode}Title`] ?? '';
  }

  /**
   * The page in another language (Game.switchLocale): every text built by the menus again, nothing else changes. The
   * texts of the page itself (data-text) are filled by applyDomTexts.
   */
  retext() {
    this.fillMenu();
    this.buildHelp();
    this.buildGuides();
    this.retextGarage();
    this.settingsPanel.build();
    if (this.shown === 'pause') this.fillPauseGuide();
    if (this.shown) this.show(this.shown);
    this.refreshChoices();
  }

  /** Switches the main menu between the mode picker ('home') and the page of a mode (LAN joins its lobby). */
  setMode(mode) {
    if (mode === this.mode) return;
    const $ = this.$;
    if (this.mode === 'lan') this.game.leaveLobby();
    if (this.mode === 'online') this.game.closeOnline();
    if (this.mode === 'garage') this.closeGarage();
    this.mode = mode;
    if (mode === 'lan') this.game.joinLobby();
    if (mode === 'online') this.game.openOnline();
    if (mode === 'garage') this.openGarage();
    $('[data-page-title]').textContent = MENU[`${mode}Title`] ?? '';
    this.screens.menu.querySelector('.menu').classList.toggle('is-wide', WIDE.includes(mode)); // the garage and the settings spread out
    this.refreshChoices();
    if (mode === 'settings') this.settingsPanel.refresh();
    this.renderNet();
    this.focusMenu();
    this.screens.menu.querySelector('.menu').scrollTop = 0;
  }

  /** Shows what belongs to the current page: `data-show` lists the pages a node is on (lan-host, lan-guest too). */
  updatePage() {
    const on = new Set([this.mode]);
    if (this.mode === 'lan') on.add(this.game.isHost ? 'lan-host' : 'lan-guest');
    for (const node of this.screens.menu.querySelectorAll('[data-show]')) {
      node.hidden = !node.dataset.show.split(' ').some((t) => on.has(t));
    }
  }

  /** The LAN and ONLINE pages and what the server says (the connection, the nickname it shows). */
  renderNet() {
    this.updatePage();
    if (this.mode !== 'lan' && this.mode !== 'online') return;
    const game = this.game;
    const L = CONFIG.ui.lan;
    const status = game.netStatus;
    const name = game.netName && game.netName !== this.settings.name ? fmt(L.renamed, { name: game.netName }) : '';
    this.$('[data-net-status]').textContent = status === 'open' ? name : status === 'connecting' ? L.connecting : L.closed;
    if (this.mode === 'lan') this.renderLan();
    else this.renderOnline();
  }

  /** Every frame while the menu is up: the countdown of an ONLINE line-up, the turning scooter of the garage. */
  tick(dt) {
    if (this.mode === 'online') this.renderCountdown();
    if (this.mode === 'garage') this.preview.update(dt);
  }

  /** Focuses the first thing of the menu page: the first mode at home, Back on the page of a mode. */
  focusMenu() {
    (this.mode === 'home' ? this.$('[data-mode]') : this.$('[data-back]')).focus({ preventScroll: true });
  }

  // ── Pause, help ──────────────────────────────────────────────────────────

  buildPause() {
    this.$('[data-resume]').addEventListener('click', () => this.game.resume());
    this.$('[data-quit]').addEventListener('click', () => this.game.quitToMenu());
  }

  /** The pause screen with the guide of the role played. */
  showPause() {
    this.fillPauseGuide();
    this.show('pause');
  }

  fillPauseGuide() {
    const role = this.game.ctx.player?.role;
    const guide = !!CONFIG.roles[role];
    this.$('[data-guide-box]').hidden = !guide;
    if (guide) {
      this.$('[data-guide-title]').textContent = fmt(TX.guideTitle, { role: CONFIG.roles[role].name });
      this.$('[data-guide]').replaceChildren(this.guide(role, false));
    }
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

// The pages of the menu, by mode (ui/menu/).
for (const part of [soloPart, lanPart, onlinePart, garagePart, endPart]) Object.defineProperties(Menus.prototype, Object.getOwnPropertyDescriptors(part));
