// The LAN page of the menu: your nickname, the places by team (click a free one, a bot's, to take it; yours to give it
// up), the host's choices of the match and Start; the others see who hosts and what is set.
// A part of Menus (ui/Menus.js adds these members to its prototype).

import { CONFIG } from '../../config.js';
import { slotName, teamSlots } from '../../net/protocol.js';
import { el, fmt, teamName } from '../text.js';

export const lanPart = {
  buildLan() {
    this.$('[data-lan-start]').addEventListener('click', () => this.game.startLan());
  },

  /** The lobby as the server last said: who plays where, what the host set. */
  renderLan() {
    const $ = this.$;
    const L = CONFIG.ui.lan;
    const lobby = this.game.lobby;
    const teamsBox = $('[data-lan-teams]');
    const note = $('[data-lan-note]');
    if (!lobby) {
      teamsBox.replaceChildren();
      note.textContent = '';
      return;
    }
    const host = lobby.players.find((p) => p.id === lobby.hostId)?.name ?? '–';
    const o = lobby.options;
    $('[data-lan-status]').textContent = fmt(L.status, {
      teams: `${teamName(o.teams[0])} vs ${teamName(o.teams[1])}`,
      arena: CONFIG.arenas[o.arena]?.name ?? o.arena,
      level: CONFIG.ai.levels[o.difficulty]?.name ?? o.difficulty,
      size: CONFIG.pitch.sizes.find((z) => z.id === o.pitchSize)?.name ?? o.pitchSize,
      host,
      players: lobby.players.length,
    });
    const owner = (team, role, index) => lobby.players.find((p) => p.slot && p.slot.team === team && p.slot.role === role && p.slot.index === index);
    teamsBox.replaceChildren(...o.teams.map((team) => {
      const column = el('div', { class: 'lan__team', style: { '--team': CONFIG.teams[team].color } }, el('div', { class: 'lan__team-name' }, teamName(team)));
      for (const { role, index } of teamSlots()) {
        const who = owner(team, role, index);
        const mine = who?.id === lobby.you;
        const b = el('button', { type: 'button', class: 'lan__slot', 'aria-pressed': String(mine) },
          el('span', {}, slotName(role, index)), el('strong', {}, who ? (mine ? `${who.name} (${L.you})` : who.name) : L.bot));
        b.disabled = !!who && !mine;
        b.addEventListener('click', () => this.game.claimPlace(mine ? null : { team, role, index }));
        column.append(b);
      }
      return column;
    }));
    $('[data-lan-start]').disabled = lobby.running || !lobby.players.some((p) => p.slot);
    note.textContent = lobby.running ? L.running : this.game.isHost ? L.host : fmt(L.wait, { host });
  },
};
