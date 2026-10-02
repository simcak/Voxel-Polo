import { CONFIG } from '../config.js';
import { coins, icon, when } from './money.js';
import { inventoryList } from './inventory.js';
import { priceBreakdown } from './PriceBreakdown.js';
import { el, fmt } from './text.js';

const KINDS = ['SKIN', 'PART', 'CLOTHING', 'SCOOTER'];

/** A row of tab buttons; `pick(id)` switches. */
function tabBar(tabs, current, pick) {
  return el('div', { class: 'segmented', role: 'tablist' }, ...tabs.map(([id, label]) => {
    const b = el('button', { type: 'button', class: 'segmented__item', role: 'tab', 'aria-selected': String(id === current), 'aria-pressed': String(id === current) }, label);
    b.addEventListener('click', () => pick(id));
    return b;
  }));
}

/** Offers of the place, filtered by kind; one picked shows its price breakdown and the buy button. */
function offersTab(body, { game, location }) {
  const T = CONFIG.ui.market;
  const online = game.online;
  let kind = 'ALL';
  let picked = null;
  let offers = [];
  const detail = el('div', { class: 'offer__detail', 'aria-live': 'polite' }, el('p', { class: 'field__hint' }, T.choose));
  const list = el('ul', { class: 'offers' });
  const filters = el('div', { class: 'segmented', role: 'group' });
  const render = () => {
    filters.replaceChildren(...['ALL', ...KINDS].map((k) => {
      const b = el('button', { type: 'button', class: 'segmented__item', 'aria-pressed': String(k === kind) }, k === 'ALL' ? T.all : T.kinds[k]);
      b.addEventListener('click', () => {
        kind = k;
        render();
      });
      return b;
    }));
    const shown = offers.filter((o) => kind === 'ALL' || o.item.kind === kind);
    list.replaceChildren(...(shown.length ? shown.map((o) => {
      const b = el('button', { type: 'button', class: `offer ${o === picked ? 'is-picked' : ''}`, 'aria-pressed': String(o === picked) },
        el('span', { class: 'offer__name' }, o.item.name), el('small', {}, o.stock ? fmt(T.stock, { n: o.stock }) : T.soldOut), el('strong', {}, coins(o.price.total)));
      b.disabled = !o.stock;
      b.addEventListener('click', () => {
        picked = o;
        render();
        showDetail();
      });
      return el('li', {}, b);
    }) : [el('li', {}, T.none)]));
  };
  const showDetail = () => {
    const buy = el('button', { type: 'button', class: 'ubtn ubtn--primary' }, fmt(T.buy, { total: coins(picked.price.total) }));
    buy.addEventListener('click', async () => {
      buy.disabled = true;
      const result = await online.attempt(online.api.buyOffer({ id: picked.id, qty: 1 }));
      if (result) await online.showOutcome(result.outcome);
      load();
    });
    detail.replaceChildren(el('h3', { class: 'sheet__subtitle' }, picked.item.name), priceBreakdown(picked.price), el('p', { class: 'field__hint' }, T.vatNote), buy);
  };
  const load = async () => {
    offers = (await online.attempt(online.api.locationOffers({ id: location.id }))) ?? [];
    picked = offers.find((o) => o.id === picked?.id) ?? null;
    render();
    if (picked) showDetail();
  };
  body.append(el('p', { class: 'note note--info' }, icon('info', 16), T.anonymous), filters, el('div', { class: 'shop__split' }, list, detail));
  load();
}

/** Rent a spot here, then put things from the inventory on offer (only an item, a count and a price: no text). */
function sellTab(body, { game, location }) {
  const T = CONFIG.ui.market;
  const online = game.online;
  const status = el('div', {});
  const form = el('form', { class: 'sell' });
  const inv = el('section', {});
  const load = async () => {
    const items = (await online.attempt(online.api.inventory())) ?? [];
    online.stores.wallet.set({ inventory: items });
    inv.replaceChildren(el('h3', { class: 'sheet__subtitle' }, T.inventory), inventoryList(game, items, load));
    const select = el('select', { class: 'field__input', id: 'sell-item' }, ...items.map(({ item, qty }) => el('option', { value: item.itemId }, `${item.name} (× ${qty})`)));
    const qty = el('input', { type: 'number', class: 'field__input', id: 'sell-qty', min: '1', step: '1', value: '1' });
    const price = el('input', { type: 'number', class: 'field__input', id: 'sell-price', min: '1', step: '1', value: String(CONFIG.economyUi.offerPrice) });
    const publish = el('button', { type: 'submit', class: 'ubtn ubtn--primary' }, T.publish);
    publish.disabled = !items.length;
    form.replaceChildren(el('h3', { class: 'sheet__subtitle' }, T.sellTitle),
      el('div', { class: 'sell__row' },
        el('label', { class: 'field' }, el('span', { class: 'field__label' }, T.item), select),
        el('label', { class: 'field' }, el('span', { class: 'field__label' }, T.qty), qty),
        el('label', { class: 'field' }, el('span', { class: 'field__label' }, T.basePrice), price)),
      publish);
    form.onsubmit = async (e) => {
      e.preventDefault();
      const offer = await online.attempt(online.api.createOffer({ locationId: location.id, itemId: select.value, qty: Number(qty.value), basePrice: Number(price.value) }));
      if (offer) {
        game.toasts.show({ kind: 'INFO', title: offer.item.name, body: T.published });
        load();
      }
    };
  };
  const rent = el('button', { type: 'button', class: 'ubtn' }, fmt(T.rent, { n: coins(location.rentPerDay) }));
  rent.addEventListener('click', async () => {
    const result = await online.attempt(online.api.rentLocation({ id: location.id }));
    if (result) {
      status.replaceChildren(el('p', { class: 'note note--good' }, fmt(T.rented, { date: when(result.rental.endsAt) })));
      await online.showOutcome(result.outcome);
    }
  });
  status.append(el('p', { class: 'field__hint' }, T.rentNote), rent);
  body.append(status, form, inv);
  load();
}

/** The workshop: the recipes of this place's specialization, with what you have of each material. */
function workshopTab(body, { game, location }) {
  const T = CONFIG.ui.market;
  const online = game.online;
  const load = async () => {
    const [recipes, items] = await Promise.all([online.attempt(online.api.recipes({ locationId: location.id })), online.attempt(online.api.inventory())]);
    if (!recipes || !body.isConnected) return;
    const have = new Map((items ?? []).map((i) => [i.item.itemId, i.qty]));
    body.replaceChildren(el('h3', { class: 'sheet__subtitle' }, T.recipes), el('ul', { class: 'cards' }, ...recipes.map((r) => {
      const missing = r.inputs.some((i) => (have.get(i.itemId) ?? 0) < i.qty);
      const craft = el('button', { type: 'button', class: 'ubtn ubtn--primary' }, missing ? T.missing : T.craft);
      craft.disabled = missing;
      craft.addEventListener('click', async () => {
        craft.disabled = true;
        const result = await online.attempt(online.api.craft({ recipeId: r.id }));
        if (result) await online.showOutcome(result.outcome);
        load();
      });
      const names = new Map((items ?? []).map((i) => [i.item.itemId, i.item.name]));
      return el('li', { class: 'card' },
        el('div', { class: 'card__head' }, el('strong', {}, r.output.name), el('span', { class: 'chip-label' }, fmt(T.cost, { n: coins(r.cost) }))),
        el('p', {}, `${T.needs}: `, ...r.inputs.map((i, k) => el('span', { class: (have.get(i.itemId) ?? 0) < i.qty ? 'is-missing' : '' },
          `${k ? ', ' : ''}${names.get(i.itemId) ?? i.itemId} × ${i.qty} (${fmt(T.have, { n: have.get(i.itemId) ?? 0 })})`))),
        craft);
    })), inventoryList(game, items ?? [], load));
  };
  body.append(el('p', {}, CONFIG.ui.phone.loading));
  load();
}

/** Renting a scooter instead of buying one (CONTRACT-REQUEST: docs/contract-requests/frontend-scooter-rental.md). */
function rentalTab(body, { game, location }) {
  const T = CONFIG.ui.market;
  const online = game.online;
  online.attempt(online.api.locationOffers({ id: location.id })).then((offers) => {
    const scooters = (offers ?? []).filter((o) => o.item.kind === 'SCOOTER');
    const hours = el('select', { class: 'field__input', id: 'rent-hours' }, ...CONFIG.economyUi.rentalHours.map((h) => el('option', { value: String(h) }, String(h))));
    body.replaceChildren(el('h3', { class: 'sheet__subtitle' }, T.rentalTitle),
      el('label', { class: 'field' }, el('span', { class: 'field__label' }, T.hours), hours),
      el('ul', { class: 'cards' }, ...scooters.map((o) => {
        const b = el('button', { type: 'button', class: 'ubtn ubtn--primary' }, fmt(T.rentFor, { hours: hours.value }));
        hours.addEventListener('change', () => (b.textContent = fmt(T.rentFor, { hours: hours.value })));
        b.addEventListener('click', async () => {
          const result = await online.attempt(online.api.rentScooter({ itemId: o.item.itemId, hours: Number(hours.value) }));
          if (result) online.showOutcome(result.outcome);
        });
        return el('li', { class: 'card' }, el('div', { class: 'card__head' }, el('strong', {}, o.item.name), el('span', {}, coins(o.price.total))), b);
      })));
  });
}

/** A shop or a workshop of the city: offers, selling from a rented spot, the workshop, scooter rental. */
export function shopPlace(body, { poi, game, rerender, tab }) {
  const T = CONFIG.ui.market;
  const location = game.online.stores.world.get().locations.find((l) => l.id === poi.refId);
  if (!location) {
    body.append(el('p', {}, CONFIG.ui.phone.loading));
    return;
  }
  const tabs = [['offers', T.tabs.offers], ['sell', T.tabs.sell], ['workshop', T.tabs.workshop]];
  if (location.specialization === 'SCOOTER') tabs.push(['rental', T.tabs.rental]);
  const current = tabs.some(([id]) => id === tab) ? tab : poi.kind === 'CRAFTING' ? 'workshop' : 'offers';
  const content = el('div', { class: 'shop__tab', role: 'tabpanel' });
  body.append(tabBar(tabs, current, (id) => {
    body.replaceChildren();
    shopPlace(body, { poi, game, rerender, tab: id });
  }), content);
  ({ offers: offersTab, sell: sellTab, workshop: workshopTab, rental: rentalTab })[current](content, { game, location });
}
