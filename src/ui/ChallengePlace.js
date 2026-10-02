import { CONFIG } from '../config.js';
import { formatSeconds } from '../core/format.js';
import { coins } from './money.js';
import { el, fmt } from './text.js';

/** The start of a challenge of the city: what to do, the reward (taxed income), the leaderboard, Start. */
export function challengePlace(body, { poi, game }) {
  const T = CONFIG.ui.challenge;
  const online = game.online;
  const c = online.stores.world.get().challenges.find((x) => x.id === poi.refId);
  if (!c) {
    body.append(el('p', {}, CONFIG.ui.phone.loading));
    return;
  }
  const start = el('button', { type: 'button', class: 'ubtn ubtn--primary' }, T.start);
  start.addEventListener('click', () => {
    game.closePanel();
    game.challenges.request(c);
  });
  const board = el('div', {}, el('p', {}, CONFIG.ui.phone.loading));
  body.append(el('p', { class: 'sheet__lead' }, fmt(T.howto, { rings: c.rings?.length ?? 0, limit: c.timeLimitSec ?? 0 })),
    el('p', { class: 'note note--info' }, fmt(T.reward, { reward: coins(c.reward) })), start, el('h3', { class: 'sheet__subtitle' }, T.board), board);
  online.attempt(online.api.leaderboard({ challengeId: c.id })).then((entries) => {
    if (!entries || !board.isConnected) return;
    const me = online.stores.world.get().roster.find((p) => p.id === online.profile?.id)?.nickname;
    board.replaceChildren(entries.length ? el('table', { class: 'sumtable leaderboard' }, el('tbody', {},
      ...entries.slice(0, CONFIG.challenges.board).map((e) => el('tr', { class: e.nickname === me ? 'is-mine' : '' },
        el('th', {}, `${e.rank}. ${e.nickname}`), el('td', {}, `${formatSeconds(e.timeMs, CONFIG.locale.current)} s`))))) : el('p', {}, T.noBoard));
  });
}
