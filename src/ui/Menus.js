import { CONFIG } from '../config.js';
import { saveSettings } from '../core/settings.js';
import { isMatchRole } from '../rules/kits.js';
import { focusFirst } from './dom.js';
import { loginForm } from './LoginForm.js';
import { SettingsPanel, choiceGroup } from './SettingsPanel.js';
import { el, fmt, guideVars, keysFor } from './text.js';

const TX = CONFIG.ui.texts;
const MENU = CONFIG.ui.menu;

/**
 * The main menu (the city, Play, the settings, how to play; the login while a server waits for one) and the pause
 * screen (resume, leave the match, the settings, the guide of your role, the controls). Bots play behind the menu.
 * Teams, roles and the match itself are the arena's (core/game/arena.js), not the menu's.
 */
export class Menus {
  constructor(root, game) {
    this.game = game;
    this.settings = game.settings;
    this.$ = (s) => root.querySelector(s);
    this.screens = { menu: this.$('#menu'), pause: this.$('#pause') };
    this.settingsPanel = new SettingsPanel(game);
    this.buildMenu();
    this.buildPause();
    this.buildHelp();
    this.buildGuides();
  }

  show(name) {
    for (const [key, node] of Object.entries(this.screens)) node.hidden = key !== name;
    const home = { menu: '[data-menu-settings]', pause: '[data-pause-settings]' }[name];
    if (home) this.settingsPanel.mountIn(this.$(home));
    this.screens[name]?.querySelector('[data-autofocus]')?.focus({ preventScroll: true });
  }

  hideAll() {
    for (const node of Object.values(this.screens)) node.hidden = true;
  }

  buildMenu() {
    const $ = this.$;
    const s = this.settings;
    $('[data-title]').textContent = CONFIG.meta.title;
    $('[data-tagline]').textContent = CONFIG.meta.tagline;
    const cities = Object.entries(CONFIG.arenas).filter(([, a]) => a.roam);
    choiceGroup($('[data-city-choices]'), cities.map(([id, a]) => ({ id, cls: 'choice--level', html: `<span>${a.roam.city}</span>` })), (id) => s.arena === id, (id) => {
      s.arena = id;
      saveSettings(s);
      this.renderPlay();
      if (this.game.ui === 'menu') this.game.startDemo(); // fly around the arena of the new city behind the menu
    }, () => this.game.sfx.play('click'));
    $('[data-play]').addEventListener('click', () => this.game.startWorld());
    this.game.online.stores.player.on(() => this.renderOnline());
    this.renderOnline();
  }

  /** The session (store `player`): who flies, the login while a server waits for one, what Play does. */
  renderOnline() {
    const $ = this.$;
    const O = CONFIG.ui.online;
    const { status, profile } = this.game.online.stores.player.get();
    $('[data-online-status]').textContent = { connecting: O.connecting, offline: O.offline, online: fmt(O.signedIn, { nickname: profile?.nickname ?? '' }) }[status] ?? '';
    const login = $('[data-online-login]');
    if (status === 'login' && !login.firstChild) login.replaceChildren(loginForm(this.game, (locale) => this.game.afterLogin(locale)));
    if (status !== 'login') login.replaceChildren();
    this.renderPlay();
  }

  /** Play: into the shared city when signed in, the city alone offline; with a server the login form takes off. */
  renderPlay() {
    const { status } = this.game.online.stores.player.get();
    const city = CONFIG.arenas[this.settings.arena]?.roam?.city ?? CONFIG.arenas[CONFIG.world.defaultArena].roam.city;
    const play = this.$('[data-play]');
    play.hidden = status === 'login';
    play.disabled = status === 'connecting';
    play.textContent = fmt(status === 'online' ? MENU.play : MENU.playOffline, { city });
  }

  /** Puts the keyboard into the login form (Play before signing in). */
  focusLogin() {
    focusFirst(this.$('[data-online-login]'));
  }

  /** Focuses the first thing of the menu (after an overlay closed). */
  focusMenu() {
    if (this.screens.menu.hidden) return;
    (this.$('[data-online-login] input') ?? this.$('[data-play]')).focus({ preventScroll: true });
  }

  buildPause() {
    const $ = this.$;
    $('[data-resume]').addEventListener('click', () => this.game.resume());
    $('[data-leave-match]').addEventListener('click', () => this.game.leaveMatch());
    $('[data-quit]').addEventListener('click', () => this.game.quitToMenu());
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

  /** The pause screen: Leave the match during one; the guide of the role played (riding around: the one picked). */
  showPause() {
    this.$('[data-leave-match]').hidden = !this.game.playing;
    const played = this.game.ctx.player?.role;
    const role = isMatchRole(played) ? played : this.game.arenaRole;
    this.$('[data-guide-title]').textContent = fmt(TX.guideTitle, { role: CONFIG.roles[role].name });
    this.$('[data-guide]').replaceChildren(this.guide(role, false));
    this.show('pause');
  }
}
