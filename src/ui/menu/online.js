// The ONLINE page of the menu: your nickname, the arena (its match: teams, pitch and bots are the same for everybody)
// and your role; Find a match, then the line-up by team with the countdown, Ready and Leave.
// A part of Menus (ui/Menus.js adds these members to its prototype).

import { CONFIG } from '../../config.js';
import { teamSlots } from '../../net/protocol.js';
import { arenaMatch } from '../../world/Pitch.js';
import { pixelIcon } from '../icons.js';
import { el, fmt, teamName } from '../text.js';

const MS = 1000;

export const onlinePart = {
  buildOnline() {
    const $ = this.$;
    $('[data-quick-find]').addEventListener('click', () => this.game.quickJoin());
    $('[data-quick-ready]').addEventListener('click', () => this.game.quickReady(!this.mySeat()?.ready));
    $('[data-quick-leave]').addEventListener('click', () => this.game.quickLeave());
  },

  mySeat() {
    const q = this.game.quick;
    return q?.seats.find((s) => s.id === q.you) ?? null;
  },

  /** The match of the arena picked, the line-up and what the buttons do now. */
  renderOnline() {
    const $ = this.$;
    const O = CONFIG.ui.online;
    const m = arenaMatch(this.settings.arena);
    $('[data-quick-preset]').textContent = fmt(O.preset, {
      teams: `${teamName(m.teams[0])} vs ${teamName(m.teams[1])}`,
      size: CONFIG.pitch.sizes.find((z) => z.id === m.pitchSize)?.name ?? m.pitchSize,
      level: CONFIG.ai.levels[m.difficulty]?.name ?? m.difficulty,
    });
    const q = this.game.quick;
    const seat = this.mySeat();
    const waiting = !!this.game.wantQuick;
    $('[data-quick-find]').hidden = waiting;
    $('[data-quick-find]').disabled = this.game.netStatus !== 'open';
    $('[data-quick-ready]').hidden = !seat || q.phase !== 'GATHERING';
    $('[data-quick-ready]').textContent = seat?.ready ? O.unready : O.ready;
    $('[data-quick-leave]').hidden = !waiting;
    $('[data-quick-teams]').replaceChildren(...(q ? this.lineUp(q) : []));
    this.quickAt = performance.now();
    this.shownCount = null;
    this.renderCountdown();
  },

  /** The line-up: a column per team, its people (role, name, ready) and how many bots play with them. */
  lineUp(q) {
    const O = CONFIG.ui.online;
    const perTeam = teamSlots().length;
    return arenaMatch(q.arena).teams.map((team) => {
      const people = q.seats.filter((s) => s.team === team);
      const rows = people.map((s) => {
        const icon = el('span', { 'aria-hidden': 'true' });
        icon.innerHTML = pixelIcon(CONFIG.roles[s.role]?.icon, 14);
        return el('li', { class: s.id === q.you ? 'is-mine' : '' }, icon, el('span', {}, s.id === q.you ? `${s.name} (${CONFIG.ui.lan.you})` : s.name),
          el('small', {}, q.phase === 'GATHERING' ? (s.ready ? O.isReady : O.waiting) : CONFIG.roles[s.role]?.name ?? ''));
      });
      return el('div', { class: 'lan__team', style: { '--team': CONFIG.teams[team].color } },
        el('div', { class: 'lan__team-name' }, teamName(team)), el('ul', { class: 'quick__people' }, ...rows), el('small', {}, fmt(O.bots, { n: perTeam - people.length })));
    });
  },

  /** The state of the line-up, its countdown in whole seconds (redrawn only when the second changes). */
  renderCountdown() {
    const O = CONFIG.ui.online;
    const q = this.game.quick;
    const left = q?.phase === 'GATHERING' ? Math.max(0, Math.ceil(q.startsIn - (performance.now() - this.quickAt) / MS)) : null;
    if (left === this.shownCount && left !== null) return;
    this.shownCount = left;
    const text = !this.game.wantQuick ? O.idle
      : !q ? O.looking
        : q.phase === 'GATHERING' ? fmt(O.gathering, { seconds: left, ready: q.seats.filter((s) => s.ready).length, seats: q.seats.length })
          : O.running;
    this.$('[data-quick-status]').textContent = text;
  },
};
