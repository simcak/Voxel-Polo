import { CONFIG } from '../config.js';
import { coins, countdown } from './money.js';
import { el, fmt } from './text.js';

/**
 * One building up for auction: its price band (nearer the arena is dearer), the starting price, the highest bid, the
 * smallest raise, the time left and the lease; a bid of at least the next allowed amount. Live through
 * auction:updated (the world store). Whether a bid leads is the server's to say: the client shows what it sent.
 */
export function auctionCard(game, auction, { label, showMap = true, after } = {}) {
  const T = CONFIG.ui.auctions;
  const online = game.online;
  const least = auction.currentBid > auction.startingPrice ? auction.currentBid + auction.minStep : auction.startingPrice;
  const input = el('input', { type: 'number', class: 'field__input', min: String(least), step: String(auction.minStep), value: String(least), 'aria-label': T.yourBid });
  const place = el('button', { type: 'submit', class: 'ubtn ubtn--primary' }, T.place);
  const form = el('form', { class: 'chat__row' }, input, place);
  const mine = online.myBids.get(auction.id);
  const status = el('p', { role: 'status', class: 'field__hint' }, mine === undefined ? '' : mine === auction.currentBid ? T.leading : T.outbid);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    place.disabled = true;
    const updated = await online.attempt(online.api.bid({ id: auction.id, amount: Number(input.value) }));
    place.disabled = false;
    if (updated) {
      online.myBids.set(updated.id, updated.currentBid);
      status.textContent = T.leading;
      online.stores.world.set({ auctions: [...online.stores.world.get().auctions.filter((a) => a.id !== updated.id), updated] });
      after?.();
    }
  });
  const map = showMap ? el('button', { type: 'button', class: 'ubtn ubtn--small' }, T.showOnMap) : null;
  map?.addEventListener('click', () => game.openPanel('map', { focus: auction.position }));
  return el('li', { class: 'card auction' },
    el('div', { class: 'card__head' }, el('strong', {}, label ?? auction.buildingId), el('span', { class: 'chip-label' }, `${fmt(T.tier, { tier: auction.districtTier })} · ${T.tierHint[auction.districtTier]}`)),
    el('table', { class: 'sumtable' }, el('tbody', {},
      el('tr', {}, el('th', {}, T.start), el('td', {}, coins(auction.startingPrice))),
      el('tr', {}, el('th', {}, T.current), el('td', {}, coins(auction.currentBid))),
      el('tr', {}, el('th', {}, T.step), el('td', {}, coins(auction.minStep))),
      el('tr', {}, el('th', {}, T.ends), el('td', {}, countdown(auction.endsAt))))),
    el('p', { class: 'field__hint' }, fmt(T.note, { hours: auction.leaseHours })),
    form, status, map);
}

/** The label of an auction: its place on the map. */
export const auctionLabel = (game, auction) => game.online.stores.world.get().pois.find((p) => p.refId === auction.id)?.label ?? auction.buildingId;

/** A building up for auction entered in the city. */
export function auctionPlace(body, { poi, game }) {
  const render = () => {
    const auction = game.online.stores.world.get().auctions.find((a) => a.id === poi.refId);
    body.replaceChildren(auction ? el('ul', { class: 'cards' }, auctionCard(game, auction, { label: poi.label, showMap: false })) : el('p', {}, CONFIG.ui.auctions.none));
  };
  render();
  const off = game.online.stores.world.on(() => body.isConnected ? !body.querySelector('input:focus') && render() : off());
}
