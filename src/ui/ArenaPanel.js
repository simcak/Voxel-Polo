import { CONFIG } from '../config.js';
import { formatNumber } from '../core/format.js';
import { teamKit } from '../rules/kits.js';
import { pixelIcon } from './icons.js';
import { el, fmt, keyLabel, keysFor, teamName } from './text.js';

const AP = CONFIG.arenaPanel;
const T = () => CONFIG.ui.arena;
const ROLES = () => Object.keys(CONFIG.roles);
const STAT_ROWS = ['goals', 'passes', 'steals', 'saves', 'hits', 'hit', 'typing'];

/**
 * The panel of the arena of a city, on the HUD while you are in the arena (or signed up): the phase and its countdown,
 * the line-up by team (role, nickname, ready), how many bots fill in and what the keys do; without a server only the
 * practice. After a match the result: the score, your numbers, the prize. It never takes the mouse: its buttons work
 * when the mouse is free, the keys (controls.keys) always.
 *
 * `update(model)` every frame: { visible, shared, title, phase, seats, mine, myId, startsIn, score, teams, role,
 * result } (core/game/arena.js); it redraws only when something shown changed.
 */
export class ArenaPanel {
  constructor(root, game) {
    this.game = game;
    this.node = root.querySelector('[data-arena]');
    this.shown = '';
  }

  update(model) {
    if (!model.visible) {
      this.node.hidden = true;
      this.shown = '';
      return;
    }
    const key = JSON.stringify(model);
    if (key === this.shown) return;
    this.shown = key;
    this.node.hidden = false;
    this.node.replaceChildren(...this.render(model));
  }

  render(m) {
    const A = T();
    const out = [el('h3', { class: 'arena__title' }, m.title)];
    if (m.result) out.push(this.result(m.result));
    if (!m.shared) {
      out.push(el('p', { class: 'arena__status' }, A.offline), this.roles(m), this.actions([['arenaPractice', A.keys.practice, () => this.game.startPractice(m.role)]]));
      return out;
    }
    out.push(el('p', { class: 'arena__status' }, this.status(m)));
    if (m.seats.length) out.push(this.lineUp(m));
    out.push(this.roles(m));
    const acts = [];
    if (!m.mine) {
      acts.push(['interact', m.phase === 'RUNNING' ? A.keys.takeOver : A.keys.join, () => this.game.arenaEnter()]);
      if (m.phase !== 'RUNNING') acts.push(['arenaPractice', A.keys.practice, () => this.game.startPractice(m.role)]);
    } else {
      if (m.phase === 'GATHERING') acts.push(['interact', m.mine.ready ? A.keys.unready : A.keys.ready, () => this.game.arenaEnter()]);
      acts.push(['arenaLeave', A.keys.leave, () => this.game.arenaLeave()]);
    }
    out.push(this.actions(acts));
    return out;
  }

  status(m) {
    const A = T();
    if (m.phase === 'GATHERING') return fmt(A.gathering, { seconds: Math.max(0, Math.ceil(m.startsIn)), ready: m.seats.filter((s) => s.ready).length, seats: m.seats.length });
    if (m.phase === 'RUNNING') return fmt(A.running, { score: m.score?.join(' : ') ?? '' });
    return A.idle;
  }

  /** The line-up: a column per team, its people and how many bots play with them. */
  lineUp(m) {
    const A = T();
    const perTeam = Object.values(CONFIG.lineup).reduce((a, b) => a + b, 0);
    return el('div', { class: 'arena__teams' }, ...m.teams.map((team) => {
      const people = m.seats.filter((s) => s.team === team);
      const kit = teamKit(team);
      const rows = people.slice(0, AP.seatsShown).map((s) => el('li', { class: s.playerId === m.myId ? 'is-mine' : '' },
        el('span', { class: 'arena__role', 'aria-hidden': 'true' }), el('span', {}, `${s.nickname}${s.playerId === m.myId ? ` ${A.you}` : ''}`),
        el('small', {}, m.phase === 'GATHERING' ? (s.ready ? A.ready : A.waiting) : CONFIG.roles[s.role]?.name ?? '')));
      rows.forEach((row, i) => (row.firstChild.innerHTML = pixelIcon(CONFIG.roles[people[i].role]?.icon ?? 'comet', 14)));
      return el('div', { class: 'arena__team', style: { '--team': kit.color } },
        el('strong', { class: 'arena__teamname' }, teamName(team)), el('ul', {}, ...rows), el('small', {}, fmt(A.bots, { n: perTeam - people.length })));
    }));
  }

  /** The role keys; the one picked is pressed. */
  roles(m) {
    const keys = CONFIG.controls.keys.arenaRoles;
    const buttons = ROLES().filter((_, i) => keys[i]).map((role, i) => {
      const b = el('button', { type: 'button', class: 'arena__btn', 'aria-pressed': String(role === m.role) });
      b.innerHTML = pixelIcon(CONFIG.roles[role].icon, 14);
      b.append(el('kbd', {}, keyLabel(keys[i])), el('span', {}, CONFIG.roles[role].name));
      b.addEventListener('click', () => this.game.pickArenaRole(role));
      return b;
    });
    return el('div', { class: 'arena__roles', role: 'group', 'aria-label': fmt(T().keys.role, { keys: keysFor('arenaRoles') }) }, ...buttons);
  }

  /** [[key action, text with {key}, what it does]] as buttons that say their key. */
  actions(list) {
    return el('div', { class: 'arena__actions' }, ...list.map(([action, text, fn]) => {
      const b = el('button', { type: 'button', class: 'arena__btn' }, fmt(text, { key: keysFor(action) }));
      b.addEventListener('click', fn);
      return b;
    }));
  }

  /** The last match: who won, the score, your numbers, the prize (or that practice pays nothing). */
  result(r) {
    const A = T();
    const R = A.result;
    const n = (v) => formatNumber(v ?? 0, CONFIG.locale.current);
    const s = r.stats ?? {};
    const value = {
      goals: s.goals ? fmt(A.goalsValue, s) : 0,
      hits: s.fired ? fmt(A.hitsValue, s) : 0,
      typing: s.typed ? fmt(A.typingValue, { quality: Math.round((s.typedQuality / s.typed) * 100) }) : A.none,
    };
    const rows = STAT_ROWS.map((k) => [A.stats[k], value[k] ?? s[k] ?? 0]).filter(([, v]) => v !== 0 && v !== A.none);
    const prize = r.practice ? R.practice
      : r.prize ? fmt(R.prize, { net: n(r.prize.netAmount ?? r.prize.amount), gross: n(r.prize.grossAmount), tax: n(r.prize.taxAmount) })
        : R.waiting;
    return el('div', { class: 'arena__result', role: 'status' },
      el('strong', {}, `${R[r.outcome]} · ${r.score.join(' : ')}`),
      rows.length ? el('table', { class: 'arena__stats' }, ...rows.map(([k, v]) => el('tr', {}, el('th', {}, k), el('td', {}, String(v))))) : null,
      el('small', {}, prize));
  }
}
