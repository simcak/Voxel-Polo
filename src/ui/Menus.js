import { CONFIG } from '../config.js';
import { saveSettings } from '../core/settings.js';
import { TEAM_IDS } from '../world/Pitch.js';
import { pixelIcon } from './icons.js';
import { el, fmt, guideVars, keysFor, teamName, uiText } from './text.js';
import { loginForm } from './LoginForm.js';
import { formatPercent } from '../core/format.js';
import { applyTheme } from './theme.js';

const TX = CONFIG.ui.texts;
const MENU = CONFIG.ui.menu;

const pageTitle = (mode) => MENU[`${mode}Title`] ?? '';

/** Main menu and the pause screen with the settings. */
export class Menus {
  constructor(root, game) {
    this.game = game;
    this.settings = game.settings;
    const $ = (s) => root.querySelector(s);
    this.$ = $;
    this.screens = { menu: $('#menu'), pause: $('#pause') };
    this.refreshers = [];
    this.mode = 'home';
    this.buildMenu();
    this.buildPause();
    this.buildHelp();
    this.buildGuides();
    this.buildOnline();
  }

  show(name) {
    for (const [key, node] of Object.entries(this.screens)) node.hidden = key !== name;
    this.screens[name]?.querySelector('[data-autofocus]')?.focus({ preventScroll: true });
  }

  hideAll() {
    for (const node of Object.values(this.screens)) node.hidden = true;
  }

  choiceGroup(container, items, isActive, onPick, isDisabled = () => false) {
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
    const refresh = () => buttons.forEach(([id, b]) => {
      b.setAttribute('aria-pressed', String(isActive(id)));
      b.disabled = isDisabled(id);
    });
    refresh();
    this.refreshers.push(refresh);
    return refresh;
  }

  refreshChoices() {
    this.refreshers.forEach((fn) => fn());
  }

  buildMenu() {
    const s = this.settings;
    const $ = this.$;
    $('[data-title]').textContent = CONFIG.meta.title;
    $('[data-tagline]').textContent = CONFIG.meta.tagline;

    const teamItems = TEAM_IDS.map((id) => ({
      id,
      cls: 'choice--team',
      html: `<span class="crest" style="--team:${CONFIG.teams[id].color}">${pixelIcon(CONFIG.teams[id].crest, 20)}</span><span>${teamName(id)}</span>`,
    }));
    const pickTeams = () => {
      saveSettings(s);
      this.refreshChoices();
      this.game.menuOptionsChanged();
      if (this.game.ui === 'menu') this.game.startDemo(); // show the new colours behind the menu
    };
    this.choiceGroup($('[data-team-choices]'), teamItems, (id) => s.team === id, (id) => {
      if (s.rival === id) s.rival = s.team; // swap
      s.team = id;
      pickTeams();
    });
    this.choiceGroup($('[data-rival-choices]'), teamItems, (id) => s.rival === id, (id) => {
      s.rival = id;
      pickTeams();
    }, (id) => id === s.team);

    this.choiceGroup($('[data-role-choices]'), this.roleItems(), (id) => s.role === id, (id) => (s.role = id));

    this.choiceGroup(
      $('[data-level-choices]'),
      Object.keys(CONFIG.ai.levels).map((id) => ({ id, cls: 'choice--level', html: `<span>${CONFIG.ai.levels[id].name ?? id}</span>` })),
      (id) => s.difficulty === id,
      (id) => {
        s.difficulty = id;
        saveSettings(s);
      },
    );

    this.choiceGroup(
      $('[data-arena-choices]'),
      Object.entries(CONFIG.arenas).map(([id, arena]) => ({ id, cls: 'choice--level', html: `<span>${arena.name}</span>` })),
      (id) => s.arena === id,
      (id) => {
        s.arena = id;
        saveSettings(s);
        if (this.game.ui === 'menu') this.game.startDemo(); // fly around the new arena behind the menu
      },
    );

    this.choiceGroup(
      $('[data-size-choices]'),
      CONFIG.pitch.sizes.map((size) => ({ id: size.id, cls: 'choice--level', html: `<span>${size.name}</span>` })),
      (id) => s.pitchSize === id,
      (id) => {
        s.pitchSize = id;
        saveSettings(s);
        if (this.game.ui === 'menu') this.game.startDemo(); // show the new size behind the menu
      },
    );

    this.choiceGroup(
      $('[data-daytime-choices]'),
      Object.entries(CONFIG.daylight.modes).map(([id, mode]) => ({ id, cls: 'choice--level', html: `<span>${mode.name}</span>` })),
      (id) => s.daytime === id,
      (id) => {
        s.daytime = id;
        saveSettings(s);
      },
    );

    this.detailChoices($('[data-detail-choices]'));

    $('[data-play]').addEventListener('click', () => this.game.startWorld());
    $('[data-play]').textContent = TX.playRoam;

    for (const b of this.screens.menu.querySelectorAll('[data-mode]')) {
      b.addEventListener('click', () => {
        this.game.sfx.play('click');
        this.setMode(b.dataset.mode);
      });
    }
    $('[data-mode="lan"]').hidden = true; // the LAN is the server's shared world now
    $('[data-back]').addEventListener('click', () => {
      this.game.sfx.play('click');
      this.setMode('home');
    });
    this.screens.menu.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.mode !== 'home' && e.target.tagName !== 'INPUT') this.setMode('home');
    });
    this.updatePage();
  }

  /** Focuses the first thing of the menu page (after an overlay closed). */
  focusMenu() {
    if (this.screens.menu.hidden) return;
    (this.mode === 'home' ? this.$('[data-mode]') : this.$('[data-back]')).focus({ preventScroll: true });
  }

  // ── Online world ─────────────────────────────────────────────────────────

  /** The Online page: who flies, which city, take off. Follows the session (store `player`). */
  buildOnline() {
    const $ = this.$;
    const s = this.settings;
    const cities = Object.entries(CONFIG.arenas).filter(([, a]) => a.roam);
    this.choiceGroup($('[data-city-choices]'), cities.map(([id, a]) => ({ id, cls: 'choice--level', html: `<span>${a.roam.city}</span>` })),
      (id) => s.arena === id, (id) => {
        s.arena = id;
        saveSettings(s);
        if (this.game.ui === 'menu') this.game.startDemo();
      });
    $('[data-take-off]').addEventListener('click', () => this.game.startWorld());
    this.game.online.stores.player.on(() => this.renderOnline());
    this.renderOnline();
  }

  renderOnline() {
    const $ = this.$;
    const O = CONFIG.ui.online;
    const { status, profile } = this.game.online.stores.player.get();
    const button = $('[data-mode="online"]');
    button.disabled = status === 'offline';
    $('[data-online-sub]').textContent = status === 'offline' ? MENU.onlineOff : MENU.onlineSub;
    if (status === 'offline' && this.mode === 'online') this.setMode('home');
    const line = { connecting: O.connecting, offline: O.offline, online: fmt(O.signedIn, { nickname: profile?.nickname ?? '' }) }[status] ?? '';
    $('[data-online-status]').textContent = line;
    const login = $('[data-online-login]');
    if (status === 'login' && !login.firstChild) login.replaceChildren(loginForm(this.game, (locale) => this.game.afterLogin(locale)));
    if (status !== 'login') login.replaceChildren();
    const ready = status === 'online';
    for (const node of [$('[data-online-cities]'), $('[data-take-off]')]) node.classList.toggle('is-off', !ready);
    $('[data-take-off]').disabled = !ready;
  }

  /** Auto, or a fixed level of CONFIG.detail.levels (each computer picks its own). */
  detailChoices(container) {
    const s = this.settings;
    const D = CONFIG.detail;
    const items = [{ id: 'auto', name: D.auto.name }, ...D.levels].map((l) => ({ id: l.id, cls: 'choice--level', html: `<span>${l.name}</span>` }));
    this.choiceGroup(container, items, (id) => s.detail === id, (id) => {
      s.detail = id;
      saveSettings(s);
    });
  }

  roleItems() {
    return Object.entries(CONFIG.roles).map(([id, role]) => ({
      id,
      cls: 'choice--role',
      html: `${pixelIcon(role.icon, 32)}<span class="choice__text"><strong>${role.name}</strong><small>${role.blurb}</small></span>`,
    }));
  }

  /** Switches the main menu between the mode picker ('home') and the 'solo' or 'lan' page. */
  setMode(mode) {
    if (mode === this.mode) return;
    const $ = this.$;
    this.mode = mode;
    $('[data-page-title]').textContent = pageTitle(mode);
    for (const legend of this.screens.menu.querySelectorAll('[data-legend-solo]')) {
      legend.textContent = uiText(mode === 'lan' ? legend.dataset.legendLan : legend.dataset.legendSolo);
    }
    this.updatePage();
    const first = mode === 'home' ? $('[data-mode]') : $('[data-back]');
    first.focus({ preventScroll: true });
    this.screens.menu.querySelector('.menu').scrollTop = 0;
  }

  /** Shows what belongs to the current page: `data-show` lists home, solo or online. */
  updatePage() {
    for (const node of this.screens.menu.querySelectorAll('[data-show]')) node.hidden = !node.dataset.show.split(' ').includes(this.mode);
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
      bind('#set-volume', () => s.volume, (v) => {
        s.volume = v;
        this.game.sfx.setVolume(v);
      }),
    ];
    this.detailChoices($('[data-pause-detail]'));
    const P = CONFIG.ui.pause;
    const locale = CONFIG.locale.current;
    this.choiceGroup($('[data-pause-font]'), CONFIG.ui.fontScale.steps.map((k) => ({ id: k, cls: 'choice--level', html: `<span>${formatPercent(k, locale, 0)}</span>` })),
      (k) => s.fontScale === k, (k) => {
        s.fontScale = k;
        saveSettings(s);
        applyTheme(s);
      });
    this.choiceGroup($('[data-pause-theme]'), CONFIG.ui.themes.list.map((id) => ({ id, cls: 'choice--level', html: `<span>${P.themes[id]}</span>` })),
      (id) => s.theme === id, (id) => {
        s.theme = id;
        saveSettings(s);
        applyTheme(s);
      });
    this.choiceGroup($('[data-pause-language]'), CONFIG.locale.available.map((id) => ({ id, cls: 'choice--level', html: `<span>${CONFIG.ui.login.languages[id]}</span>` })),
      (id) => s.locale === id, (id) => this.game.switchLocale(id));
    $('[data-resume]').addEventListener('click', () => this.game.resume());
    $('[data-quit]').addEventListener('click', () => this.game.quitToMenu());
    $('[data-leave-match]').addEventListener('click', () => this.game.leaveMatch());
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

  showPause() {
    this.$('[data-leave-match]').hidden = !this.game.playing;
    this.syncers.forEach((sync) => sync());
    this.refreshChoices();
    const role = this.game.ctx.player?.role ?? this.settings.role;
    this.$('[data-guide-title]').textContent = fmt(TX.guideTitle, { role: CONFIG.roles[role].name });
    this.$('[data-guide]').replaceChildren(this.guide(role, false));
    this.show('pause');
  }
}
