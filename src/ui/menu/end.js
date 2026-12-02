// The end-of-match screen: who won and why, the score, your numbers; Play again (LAN: back to the lobby) and the page of
// the mode to change team, role or arena. A secret code typed on it (ui.flyCode) flies you round the city of the arena
// (the ones with a city): an easter egg, never shown anywhere.
// A part of Menus (ui/Menus.js adds these members to its prototype).

import { CONFIG } from '../../config.js';
import { el, fmt, teamName } from '../text.js';

const TX = CONFIG.ui.texts;
const END = CONFIG.ui.end;
const CODE = CONFIG.ui.flyCode.toLowerCase();

export const endPart = {
  buildEnd() {
    this.$('[data-again]').addEventListener('click', () => this.game.playAgain());
    this.$('[data-change]').addEventListener('click', () => this.game.changeTeamRole());
    this.flyTyped = '';
    window.addEventListener('keydown', (e) => {
      if (this.game.ui !== 'over' || e.repeat || e.key.length !== 1) return;
      this.flyTyped = (this.flyTyped + e.key.toLowerCase()).slice(-CODE.length);
      if (this.flyTyped !== CODE) return;
      this.flyTyped = '';
      if (CONFIG.arenas[this.game.ctx.pitch.arena]?.roam) this.game.flyAround();
    });
  },

  /** `mode`: 'solo' | 'lan' | 'online', the match just played. */
  showEnd(match, player, mode) {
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
    $('[data-again]').textContent = mode === 'lan' ? END.backToLobby : END.again;
    $('[data-change]').hidden = mode === 'lan'; // the lobby is where a LAN player changes place
    $('[data-change]').textContent = mode === 'online' ? END.changeArena : END.changeTeam;
    this.flyTyped = '';
    this.show('end');
  },
};
