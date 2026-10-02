import { CONFIG } from '../../config.js';
import { auctionCard, auctionLabel } from '../AuctionView.js';
import { inventoryList } from '../inventory.js';
import { coins, countdown, delta, refreshCountdowns } from '../money.js';
import { el, fmt } from '../text.js';

/** A business of mine: its lease, fees and revenue; without an idea yet, the ideas to pick from. */
function businessCard(game, b, ideas, after) {
  const T = CONFIG.ui.business;
  const online = game.online;
  const idea = ideas.find((i) => i.id === b.ideaId);
  const card = el('li', { class: 'card' },
    el('div', { class: 'card__head' }, el('strong', {}, idea?.title ?? T.pick), el('span', { class: 'chip-label' }, b.buildingId)),
    el('table', { class: 'sumtable' }, el('tbody', {},
      el('tr', {}, el('th', {}, T.ends), el('td', {}, countdown(b.leaseEndsAt))),
      el('tr', {}, el('th', {}, T.fees), el('td', {}, coins(b.dailyFees))),
      el('tr', {}, el('th', {}, T.revenue), el('td', {}, delta(b.revenueToday))))));
  if (!idea) {
    card.append(el('ul', { class: 'cards' }, ...ideas.map((i) => {
      const open = el('button', { type: 'button', class: 'ubtn ubtn--primary' }, T.open);
      open.addEventListener('click', async () => {
        // CONTRACT-REQUEST: docs/contract-requests/frontend-business-idea.md
        const result = await online.attempt(online.api.chooseIdea({ id: b.id, ideaId: i.id }));
        if (result) await online.showOutcome(result.outcome);
        after();
      });
      return el('li', { class: 'card' }, el('strong', {}, i.title), el('p', {}, i.summary),
        el('p', { class: 'field__hint' }, [fmt(T.startCost, { n: coins(i.startCost) }), fmt(T.dailyFees, { n: coins(i.dailyFees) }), `${T.risk}: ${T.risks[i.risk]}`].join(' · ')), open);
    })));
  }
  return card;
}

/** Market in the phone: the auctions of the city, my businesses and my inventory (skins to put on). */
export const marketApp = () => {
  let view = null;
  let phone = null;
  let tab = 'auctions';
  const render = async () => {
    const game = phone.game;
    const online = game.online;
    const T = CONFIG.ui;
    const tabs = [['auctions', T.auctions.title], ['business', T.business.mine], ['inventory', T.market.inventory]];
    const bar = el('div', { class: 'segmented', role: 'tablist' }, ...tabs.map(([id, label]) => {
      const b = el('button', { type: 'button', class: 'segmented__item', role: 'tab', 'aria-selected': String(id === tab), 'aria-pressed': String(id === tab) }, label);
      b.addEventListener('click', () => {
        tab = id;
        render();
      });
      return b;
    }));
    const body = el('div', { class: 'wallet__tab', role: 'tabpanel' });
    view.replaceChildren(bar, body);
    if (tab === 'auctions') {
      const auctions = online.stores.world.get().auctions;
      body.append(auctions.length ? el('ul', { class: 'cards' }, ...auctions.map((a) => auctionCard(game, a, { label: auctionLabel(game, a) }))) : el('p', {}, T.auctions.none));
    } else if (tab === 'business') {
      const [businesses, ideas] = await Promise.all([online.attempt(online.api.businesses()), online.attempt(online.api.businessIdeas())]);
      if (!view?.contains(body)) return;
      body.append((businesses ?? []).length ? el('ul', { class: 'cards' }, ...businesses.map((b) => businessCard(game, b, ideas ?? [], render))) : el('p', {}, T.business.none));
    } else {
      const items = (await online.attempt(online.api.inventory())) ?? [];
      if (view?.contains(body)) body.append(inventoryList(game, items, render));
    }
  };
  return {
    id: 'market',
    icon: 'auction',
    mount(node, p, data) {
      view = node;
      phone = p;
      tab = data?.tab ?? 'auctions';
      render();
    },
    update() {
      if (tab === 'auctions' && !view.querySelector('input:focus')) render();
    },
    tick() {
      if (view) refreshCountdowns(view);
    },
    unmount() {
      view = null;
    },
  };
};
