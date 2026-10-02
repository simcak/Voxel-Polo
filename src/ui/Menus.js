import { CONFIG } from '../config.js';
import { saveSettings } from '../core/settings.js';
import { TEAM_IDS } from '../world/Pitch.js';
import { pixelIcon } from './icons.js';
import { el, fmt, guideVars, keysFor, teamName, uiText } from './text.js';
import { slotName, teamSlots } from '../net/protocol.js';
import { lanAvailable } from '../net/NetClient.js';
import { HUMANS_PER_TEAM, MATCH_MODES, NICKNAME } from '../../shared/src/constants.js';
import { loginForm } from './LoginForm.js';
import { formatNumber, formatPercent } from '../core/format.js';
import { applyTheme } from './theme.js';

const TX = CONFIG.ui.texts;
const MENU = CONFIG.ui.menu;
const END = CONFIG.ui.end;

const pageTitle = (mode) => MENU[`${mode}Title`] ?? '';

/** Main menu (mode picker, then the Solo or LAN page), pause screen with settings, and the end-of-match screen. */
export class Menus {
  constructor(root, game) {
    this.game = game;
    this.settings = game.settings;
    const $ = (s) => root.querySelector(s);
    this.$ = $;
    this.screens = { menu: $('#menu'), pause: $('#pause'), end: $('#end'), arrival: $('#arrival') };
    this.refreshers = [];
    this.mode = 'home';
    this.buildMenu();
    this.buildPause();
    this.buildHelp();
    this.buildGuides();
    this.buildArrival();
    this.buildOnline();
    $('[data-again]').addEventListener('click', () => game.playAgain());
    $('[data-roam]').addEventListener('click', () => game.startRoam());
    $('[data-menu]').addEventListener('click', () => game.quitToMenu());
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
        this.game.menuOptionsChanged();
      },
    );

    this.choiceGroup(
      $('[data-arena-choices]'),
      Object.entries(CONFIG.arenas).map(([id, arena]) => ({ id, cls: 'choice--level', html: `<span>${arena.name}</span>` })),
      (id) => s.arena === id,
      (id) => {
        s.arena = id;
        saveSettings(s);
        this.updatePlayLabel();
        this.game.menuOptionsChanged();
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
        this.game.menuOptionsChanged();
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
        this.game.menuOptionsChanged();
      },
    );

    this.detailChoices($('[data-detail-choices]'));

    $('[data-play]').addEventListener('click', () => this.game.startMatch());
    this.updatePlayLabel();

    for (const b of this.screens.menu.querySelectorAll('[data-mode]')) {
      b.addEventListener('click', () => {
        this.game.sfx.play('click');
        this.setMode(b.dataset.mode);
      });
    }
    if (!lanAvailable()) {
      $('[data-mode="lan"]').disabled = true;
      $('[data-lan-sub]').textContent = TX.lanOff;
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

  /** Play flies to the arena first when it has land around it. */
  updatePlayLabel() {
    this.$('[data-play]').textContent = CONFIG.arenas[this.settings.arena]?.roam ? TX.playRoam : TX.playMatch;
  }

  // ── Arriving in the arena (free flight) ──────────────────────────────────

  buildArrival() {
    const s = this.settings;
    const $ = this.$;
    const A = CONFIG.ui.arrival;
    const save = () => {
      saveSettings(s);
      this.arrivalShown = '';
    };
    this.choiceGroup($('[data-arrival-modes]'), MATCH_MODES.map((id) => ({ id, cls: 'choice--level', html: `<span>${A.modes[id]}</span>` })),
      (id) => s.matchMode === id, (id) => {
        s.matchMode = id;
        save();
      }, (id) => !this.modeAvailable(id));
    this.choiceGroup($('[data-arrival-sizes]'), CONFIG.pitch.sizes.map((size) => ({ id: size.id, cls: 'choice--level', html: `<span>${size.name}</span>` })),
      (id) => s.pitchSize === id, (id) => {
        s.pitchSize = id;
        save();
      });
    this.choiceGroup($('[data-arrival-levels]'), Object.keys(CONFIG.ai.levels).map((id) => ({ id, cls: 'choice--level', html: `<span>${CONFIG.ai.levels[id].name ?? id}</span>` })),
      (id) => s.difficulty === id, (id) => {
        s.difficulty = id;
        save();
      });
    const humans = Array.from({ length: HUMANS_PER_TEAM.max - HUMANS_PER_TEAM.min + 1 }, (_, i) => HUMANS_PER_TEAM.min + i);
    this.choiceGroup($('[data-arrival-humans]'), humans.map((n) => ({ id: n, cls: 'choice--level', html: `<span>${n}</span>` })),
      (n) => s.humansPerTeam === n, (n) => {
        s.humansPerTeam = n;
        save();
      });
    this.choiceGroup($('[data-arrival-roles]'), this.roleItems(), (id) => s.role === id, (id) => {
      s.role = id;
      save();
    });
    $('[data-arrival-fly]').textContent = TX.keepFlying;
    $('[data-arrival-start]').addEventListener('click', () => this.game.startFromArrival());
    $('[data-arrival-fly]').addEventListener('click', () => this.game.keepFlying());
  }

  /** SOLO always; LAN with a server behind the page; ONLINE signed in to a server. */
  modeAvailable(mode) {
    if (mode === 'LAN') return lanAvailable();
    if (mode === 'ONLINE') return this.game.online.status === 'online';
    return true;
  }

  /** The match menu in the arena: SOLO / LAN / ONLINE and the settings; in a LAN match who is here and the host's start. */
  showArrival() {
    const $ = this.$;
    const lan = this.game.inLan;
    if (!this.modeAvailable(this.settings.matchMode)) this.settings.matchMode = MATCH_MODES[0];
    $('[data-arrival-title]').textContent = CONFIG.arenas[this.game.ctx.pitch.arena].name;
    $('[data-arrival-setup]').hidden = lan;
    $('[data-arrival-solo]').hidden = lan;
    $('[data-arrival-people]').hidden = !lan;
    this.arrivalShown = '';
    this.refreshChoices();
    this.updateArrival();
    this.show('arrival');
  }

  /** Keeps the menu in the arena up to date while it is open (the LAN list, matchmaking). */
  updateArrival() {
    const $ = this.$;
    const { ctx } = this.game;
    const city = ctx.pitch.region?.cfg.roam.city ?? '';
    if (!this.game.inLan) {
      const A = CONFIG.ui.arrival;
      const mode = this.settings.matchMode;
      const queue = this.game.online.stores.world.get().matchmaking;
      const shown = `${mode}|${queue?.status ?? ''}|${queue?.queued ?? ''}|${this.game.online.status}`;
      if (shown === this.arrivalShown) return;
      this.arrivalShown = shown;
      this.refreshChoices();
      $('[data-arrival-text]').textContent = fmt(TX.arrivalSolo, { city });
      const off = { LAN: A.lanOff, ONLINE: A.onlineOff };
      $('[data-arrival-note]').textContent = [A.hints[mode], mode === 'SOLO' ? '' : A.bots, ...MATCH_MODES.filter((m) => !this.modeAvailable(m)).map((m) => off[m])].filter(Boolean).join(' ');
      for (const node of this.screens.arrival.querySelectorAll('[data-arrival-for]')) node.hidden = !node.dataset.arrivalFor.split(' ').includes(mode);
      $('[data-arrival-solo]').hidden = mode === 'LAN';
      const start = $('[data-arrival-start]');
      start.hidden = start.disabled = false;
      start.textContent = mode === 'LAN' ? A.openLan : mode === 'ONLINE' ? (queue ? A.cancel : A.search) : TX.startMatch;
      const status = $('[data-arrival-queue]');
      status.hidden = !queue;
      status.textContent = queue ? fmt(A.queued, { n: queue.queued ?? 1 }) : '';
      return;
    }
    const net = this.game.net;
    const people = ctx.riders.filter((r) => r.owner !== null && r.owner !== undefined);
    const here = people.filter((r) => ctx.sim.arrived?.has(r.id));
    const host = net.lobby?.players.find((p) => p.id === net.lobby.hostId)?.name ?? '';
    const shown = people.map((r) => `${r.id}:${here.includes(r)}`).join() + net.isHost;
    if (shown === this.arrivalShown) return;
    this.arrivalShown = shown;
    const vars = { here: here.length, total: people.length, host };
    $('[data-arrival-text]').textContent = fmt(net.isHost ? TX.arrivalHost : TX.arrivalWait, vars);
    $('[data-arrival-people]').replaceChildren(...people.map((r) => el(
      'li', { class: here.includes(r) ? 'is-here' : '' }, el('span', {}, r.name), el('small', {}, here.includes(r) ? TX.arrivalHere : TX.arrivalAway),
    )));
    const start = $('[data-arrival-start]');
    start.textContent = TX.startMatch;
    start.hidden = !net.isHost;
    start.disabled = !ctx.sim.gathered;
  }

  /** Switches the main menu between the mode picker ('home') and the 'solo' or 'lan' page. */
  setMode(mode) {
    if (mode === this.mode) return;
    const $ = this.$;
    if (this.mode === 'lan') this.game.leaveLobby();
    this.mode = mode;
    if (mode === 'lan') this.game.joinLobby();
    $('[data-page-title]').textContent = pageTitle(mode);
    for (const legend of this.screens.menu.querySelectorAll('[data-legend-solo]')) {
      legend.textContent = uiText(mode === 'lan' ? legend.dataset.legendLan : legend.dataset.legendSolo);
    }
    this.updatePage();
    const first = mode === 'home' ? $('[data-mode]') : $('[data-back]');
    first.focus({ preventScroll: true });
    this.screens.menu.querySelector('.menu').scrollTop = 0;
  }

  /** Shows what belongs to the current page: `data-show` lists home, solo, lan, lan-host or lan-guest. */
  updatePage() {
    const lan = this.mode === 'lan';
    const host = lan && !!this.net?.isHost;
    const on = new Set([this.mode]);
    if (lan) on.add(host ? 'lan-host' : 'lan-guest');
    for (const node of this.screens.menu.querySelectorAll('[data-show]')) {
      node.hidden = !node.dataset.show.split(' ').some((t) => on.has(t));
    }
    if (this.net?.lobby?.running) this.$('[data-lan-start]').hidden = true;
  }

  // ── LAN lobby ────────────────────────────────────────────────────────────

  /** Wires the LAN page to the lobby connection (only when the page came from the LAN server). */
  buildLan(net) {
    const $ = this.$;
    this.net = net;
    const name = $('[data-lan-name]');
    name.maxLength = NICKNAME.maxLength;
    name.value = this.settings.name;
    name.addEventListener('change', () => {
      this.settings.name = name.value.trim().slice(0, NICKNAME.maxLength) || CONFIG.ui.defaultName;
      name.value = this.settings.name;
      saveSettings(this.settings);
      net.setName(this.settings.name);
    });
    name.addEventListener('keydown', (e) => e.stopPropagation()); // typing a name is not flying
    $('[data-lan-start]').addEventListener('click', () => {
      this.game.sfx.unlock();
      net.start();
    });
    this.renderLan(null);
  }

  /** Lobby: who plays where. Click a free place (a bot) to take it, click yours to give it up. */
  renderLan(lobby) {
    const $ = this.$;
    const net = this.net;
    if (!net) return;
    const status = $('[data-lan-status]');
    const teamsBox = $('[data-lan-teams]');
    const start = $('[data-lan-start]');
    const note = $('[data-lan-note]');
    this.updatePage();
    if (!lobby) {
      status.textContent = TX.lanConnecting;
      teamsBox.replaceChildren();
      note.textContent = '';
      return;
    }
    const host = lobby.players.find((p) => p.id === lobby.hostId);
    const o = lobby.options;
    const level = CONFIG.ai.levels[o.difficulty]?.name ?? o.difficulty;
    const size = CONFIG.pitch.sizes.find((z) => z.id === o.pitchSize)?.name ?? o.pitchSize;
    const arena = CONFIG.arenas[o.arena]?.name ?? o.arena;
    status.textContent = fmt(TX.lanStatus, {
      teams: `${teamName(o.teams[0])} vs ${teamName(o.teams[1])}`, arena, level, size, host: host?.name ?? '–', players: lobby.players.length,
    });
    const owner = (team, role, index) => lobby.players.find((p) => p.slot && p.slot.team === team && p.slot.role === role && p.slot.index === index);
    teamsBox.replaceChildren(...o.teams.map((team) => {
      const T = CONFIG.teams[team];
      const column = el('div', { class: 'lan__team', style: { '--team': T.color } });
      column.append(el('div', { class: 'lan__team-name' }, teamName(team)));
      for (const { role, index } of teamSlots()) {
        const who = owner(team, role, index);
        const mine = who?.id === lobby.you;
        const b = el('button', { type: 'button', class: 'lan__slot', 'aria-pressed': String(mine) });
        b.append(el('span', {}, slotName(role, index)), el('strong', {}, who ? (mine ? `${who.name} (${TX.playerName})` : who.name) : TX.bot));
        b.disabled = !!who && !mine;
        b.addEventListener('click', () => net.claim(mine ? null : { team, role, index }));
        column.append(b);
      }
      return column;
    }));
    const isHost = lobby.hostId === lobby.you;
    start.disabled = !lobby.players.some((p) => p.slot);
    note.textContent = lobby.running ? TX.lanRunning : isHost ? TX.lanHost : fmt(TX.lanWait, { host: host?.name ?? '' });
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
    this.syncers.forEach((sync) => sync());
    this.refreshChoices();
    const role = this.game.ctx.player?.role ?? this.settings.role;
    this.$('[data-guide-title]').textContent = fmt(TX.guideTitle, { role: CONFIG.roles[role].name });
    this.$('[data-guide]').replaceChildren(this.guide(role, false));
    this.show('pause');
  }

  /**
   * The prize of a LAN or ONLINE match (match:prize: a Transaction with gross, tax and net) on the end screen; a match
   * still waiting for it says so; Solo says it pays nothing.
   */
  showPrize(transaction) {
    const node = this.$('[data-end-prize]');
    const T = CONFIG.ui.prize;
    const money = this.game.onlineMatch || this.game.inLan;
    node.hidden = false;
    if (!money) {
      node.replaceChildren(el('small', {}, T.solo));
      return;
    }
    if (!transaction) {
      node.replaceChildren(el('small', {}, T.waiting));
      return;
    }
    const n = (v) => formatNumber(v ?? 0, CONFIG.locale.current);
    node.replaceChildren(el('strong', {}, T.title), el('span', { class: 'prize__net' }, `+${n(transaction.netAmount ?? transaction.amount)}`),
      el('small', {}, fmt(T.line, { gross: n(transaction.grossAmount), tax: n(transaction.taxAmount), net: n(transaction.netAmount ?? transaction.amount) })));
  }

  showEnd(match, player) {
    const $ = this.$;
    const [a, b] = match.teams;
    const title = match.winner ? fmt(TX.win, { team: teamName(match.winner).toUpperCase() }) : TX.draw;
    const titleEl = $('[data-end-title]');
    titleEl.textContent = title;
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
    this.showPrize(this.game.onlineMatch?.prize ?? null);
    $('[data-again]').textContent = this.game.inLan ? TX.backToLobby : TX.playAgain;
    const roam = $('[data-roam]');
    roam.hidden = this.game.inLan || !CONFIG.arenas[this.settings.arena]?.roam;
    if (!roam.hidden) roam.textContent = fmt(TX.flyAround, { city: CONFIG.arenas[this.settings.arena].roam.city });
    this.show('end');
  }
}
