import { CONFIG } from '../../config.js';
import { icon } from '../money.js';
import { el } from '../text.js';

const KIND_ICON = { STORY: 'npc', BUSINESS: 'auction', CHALLENGE: 'ring' };

/** Quest log: what is going on, what is waiting, the business path and what is done. A quest shows on the map. */
export const questsApp = () => {
  let view = null;
  let phone = null;
  const card = (q) => {
    const T = CONFIG.ui.quests;
    const game = phone.game;
    const actions = [];
    if (q.status === 'AVAILABLE') {
      const accept = el('button', { type: 'button', class: 'ubtn ubtn--small ubtn--primary' }, T.accept);
      accept.addEventListener('click', () => game.online.acceptQuest(q.id));
      actions.push(accept);
    }
    if (q.position && q.status !== 'DONE') {
      const show = el('button', { type: 'button', class: 'ubtn ubtn--small' }, icon('map', 16), T.showOnMap);
      show.addEventListener('click', () => game.openPanel('map', { focus: q.position }));
      actions.push(show);
    }
    if (q.npcId && q.status === 'ACTIVE') {
      const talk = el('button', { type: 'button', class: 'ubtn ubtn--small' }, icon('chat', 16), T.talk);
      talk.addEventListener('click', () => phone.openApp('chat', { npcId: q.npcId }));
      actions.push(talk);
    }
    return el('li', { class: `quest quest--${q.status.toLowerCase()}` },
      el('div', { class: 'quest__head' }, icon(KIND_ICON[q.kind] ?? 'quest', 20), el('strong', {}, q.title), el('span', { class: 'chip-label' }, T.status[q.status])),
      el('p', {}, q.summary),
      actions.length ? el('div', { class: 'quest__actions' }, ...actions) : null);
  };
  const section = (title, list) => (list.length ? el('section', { class: 'quests__section' }, el('h3', { class: 'sheet__subtitle' }, title), el('ul', { class: 'quests' }, ...list.map(card))) : null);
  const render = () => {
    const T = CONFIG.ui.quests;
    const quests = phone.game.online.stores.world.get().quests;
    if (!quests.length) {
      view.replaceChildren(el('p', {}, CONFIG.ui.phone.empty));
      return;
    }
    const of = (pred) => quests.filter(pred);
    view.replaceChildren(...[
      section(T.active, of((q) => q.status === 'ACTIVE' && q.kind !== 'BUSINESS')),
      section(T.business, of((q) => q.kind === 'BUSINESS' && q.status !== 'DONE')),
      section(T.available, of((q) => q.status === 'AVAILABLE' && q.kind !== 'BUSINESS')),
      section(T.done, of((q) => q.status === 'DONE')),
    ].filter(Boolean));
  };
  return {
    id: 'quests',
    icon: 'quest',
    badge: (game) => game.online.stores.world.get().quests.filter((q) => q.status === 'AVAILABLE').length,
    mount(node, p) {
      view = node;
      phone = p;
      phone.game.online.refreshQuests();
      render();
    },
    update: () => render(),
  };
};
