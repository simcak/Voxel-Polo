// The market: shops of the cities, anonymous offers (no seller, no free text), renting a place and selling from it,
// building auctions every 24 game hours, businesses in won buildings, crafting and scooter rental.
import { CONFIG } from '../../../config.js';
import { EVENTS } from '../../../../shared/src/events.js';
import { formatNumber } from '../../../core/format.js';
import { MockError } from '../server.js';
import { FIXTURES as F, itemById, shopById } from '../fixtures.js';
import { itemRef } from './profile.js';
import { addTaxableIncome } from './money.js';

const M = CONFIG.mock;
const DAY_HOURS = 24;
const L = () => F.lessons;

const locationOut = (server, s) => ({
  id: s.id, worldId: s.worldId, name: server.loc(s.name), specialization: s.specialization, position: s.position,
  districtTier: s.districtTier, rentPerDay: s.rentPerDay,
});

const offerOut = (server, o) => ({ id: o.id, locationId: o.locationId, item: itemRef(server, o.itemId), price: server.price(o.basePrice, o.fees, o.vat), stock: o.stock });

const auctionOut = (server, a) => ({
  id: a.id, worldId: a.worldId, buildingId: a.buildingId, position: a.position, districtTier: a.districtTier, startingPrice: a.startingPrice,
  currentBid: a.currentBid, minStep: a.minStep, endsAt: server.iso(a.endsAt), leaseHours: a.leaseHours,
});

const businessOut = (server, b) => ({
  id: b.id, buildingId: b.buildingId, ownerId: server.state.player.id, ideaId: b.ideaId ?? '', leaseEndsAt: server.iso(b.leaseEndsAt),
  dailyFees: b.dailyFees, revenueToday: b.revenueToday,
});

const ideaOf = (id) => F.businessIdeas.find((i) => i.id === id);

function rentalAt(server, locationId) {
  return server.state.rentals.find((r) => r.locationId === locationId && r.endsAt > server.now());
}

/** An outcome made of mock texts (for events the fixtures have no template for). */
function textOutcome(server, verdict, lessonId, key, vars, coinsDelta) {
  return server.outcome({ verdict, lessonId, title: server.both(`${key}Title`, vars), explanation: server.both(`${key}Body`, vars), coinsDelta }, {}, { coinsDelta });
}

export function install(server) {
  const offer = (id) => server.state.offers.find((o) => o.id === id) ?? (() => {
    throw new MockError('NOT_FOUND', id);
  })();

  server.route('marketLocations', ({ query }) => F.shops.filter((s) => !query.worldId || s.worldId === query.worldId).map((s) => locationOut(server, s)));

  server.route('locationOffers', ({ params }) => {
    if (!shopById(params.id)) throw new MockError('NOT_FOUND', params.id);
    return server.state.offers.filter((o) => o.locationId === params.id && o.stock > 0).map((o) => offerOut(server, o));
  });

  server.route('createOffer', ({ body }) => {
    const { locationId, itemId } = body;
    const qty = Math.round(Number(body.qty));
    const basePrice = Math.round(Number(body.basePrice));
    if (!shopById(locationId) || !itemById(itemId)) throw new MockError('NOT_FOUND', locationId);
    if (!rentalAt(server, locationId)) throw new MockError('RESTRICTED', 'rent a place first');
    if (!(qty > 0) || !(basePrice >= M.market.minPrice && basePrice <= M.market.maxPrice)) throw new MockError('VALIDATION', 'qty or price');
    if ((server.state.inventory[itemId] ?? 0) < qty) throw new MockError('CONFLICT', 'not enough in the inventory');
    server.state.inventory[itemId] -= qty;
    const o = { id: server.id('offer'), locationId, itemId, basePrice, fees: 0, vat: 'VAT', stock: qty, own: true };
    server.state.offers.push(o);
    return offerOut(server, o);
  });

  server.route('buyOffer', ({ params, body }) => {
    const o = offer(params.id);
    const qty = Math.max(1, Math.round(Number(body.qty ?? 1)));
    if (o.own) throw new MockError('CONFLICT', 'own offer');
    if (o.stock < qty) throw new MockError('CONFLICT', 'sold out');
    const price = server.price(o.basePrice * qty, o.fees * qty, o.vat);
    const item = itemById(o.itemId);
    server.afford(price.total);
    const tx = server.book({
      amount: -price.total, type: 'PURCHASE', reasonCode: 'PURCHASE', description: server.both('txPurchase', { item: item.name, qty }),
      grossAmount: price.total, taxAmount: price.vatAmount, netAmount: price.total - price.vatAmount,
    });
    o.stock -= qty;
    server.state.inventory[o.itemId] = (server.state.inventory[o.itemId] ?? 0) + qty;
    const locale = server.locale;
    const vars = {
      total: formatNumber(price.total, locale), basePrice: formatNumber(price.basePrice, locale), vatAmount: formatNumber(price.vatAmount, locale),
      vatPercent: Math.round(price.vatRate * 100), fees: formatNumber(price.fees, locale), item: item.name,
    };
    const outcome = server.outcome(item.isScam ? L().purchaseScam : L().purchase, vars, { coinsDelta: -price.total });
    return { offer: offerOut(server, o), transaction: server.txOut(tx), outcome };
  });

  server.route('rentLocation', ({ params }) => {
    const shop = shopById(params.id);
    if (!shop) throw new MockError('NOT_FOUND', params.id);
    server.book({ amount: -shop.rentPerDay, type: 'FEE', reasonCode: 'RENT', description: server.both('txRent', { place: shop.name }) });
    const day = server.hours(DAY_HOURS);
    const current = rentalAt(server, shop.id);
    if (current) current.endsAt += day;
    else server.state.rentals.push({ locationId: shop.id, endsAt: server.now() + day });
    const rental = rentalAt(server, shop.id);
    const vars = { place: shop.name, rentPerDay: formatNumber(shop.rentPerDay, server.locale) };
    return { rental: { locationId: shop.id, endsAt: server.iso(rental.endsAt), rentPerDay: shop.rentPerDay }, outcome: server.outcome(L().rent, vars, { coinsDelta: -shop.rentPerDay }) };
  });

  // ── Auctions and businesses ──
  server.route('auctions', ({ query }) => server.state.auctions.filter((a) => !a.ended && (!query.worldId || a.worldId === query.worldId)).map((a) => auctionOut(server, a)));

  server.route('bid', ({ params, body }) => {
    const a = server.state.auctions.find((x) => x.id === params.id);
    if (!a || a.ended) throw new MockError('NOT_FOUND', params.id);
    const amount = Math.round(Number(body.amount));
    const least = a.leader ? a.currentBid + a.minStep : a.startingPrice;
    if (!(amount >= least)) throw new MockError('VALIDATION', `at least ${least}`);
    if (a.leader === 'player') throw new MockError('CONFLICT', 'already leading');
    server.afford(amount);
    a.currentBid = amount;
    a.leader = 'player';
    a.botAt = server.now() + server.between(M.auctions.botDelay) * 1000;
    server.emit(EVENTS.AUCTION_UPDATED, { auction: auctionOut(server, a) });
    return auctionOut(server, a);
  });

  server.route('businesses', () => server.state.businesses.map((b) => businessOut(server, b)));

  server.route('businessIdeas', () => F.businessIdeas.map((i) => ({
    id: i.id, title: server.loc(i.title), summary: server.loc(i.summary), specialization: i.specialization, startCost: i.startCost, dailyFees: i.dailyFees, risk: i.risk,
  })));

  // CONTRACT-REQUEST: docs/contract-requests/frontend-business-idea.md
  server.route('chooseIdea', ({ params, body }) => {
    const b = server.state.businesses.find((x) => x.id === params.id);
    const idea = ideaOf(body.ideaId);
    if (!b || !idea) throw new MockError('NOT_FOUND', params.id);
    if (b.ideaId) throw new MockError('CONFLICT', 'idea chosen');
    server.book({ amount: -idea.startCost, type: 'FEE', reasonCode: 'BUSINESS_FEES', description: server.both('txStart', { idea: idea.title }) });
    Object.assign(b, { ideaId: idea.id, dailyFees: idea.dailyFees, settledAt: server.now() });
    const vars = { idea: idea.title, startCost: formatNumber(idea.startCost, server.locale), dailyFees: formatNumber(idea.dailyFees, server.locale) };
    return { business: businessOut(server, b), outcome: textOutcome(server, 'NEUTRAL', 'business-start', 'outBusiness', vars, -idea.startCost) };
  });

  // CONTRACT-REQUEST: docs/contract-requests/frontend-scooter-rental.md
  server.route('rentScooter', ({ params, body }) => {
    const item = itemById(params.itemId);
    if (!item || item.kind !== 'SCOOTER') throw new MockError('NOT_FOUND', params.itemId);
    const hours = Math.round(Number(body.hours));
    if (!(hours >= 1 && hours <= M.scooterRental.maxHours)) throw new MockError('VALIDATION', 'hours');
    const perHour = Math.max(1, Math.round(item.basePrice * M.scooterRental.hourShare));
    const price = server.price(perHour * hours, 0, 'VAT');
    server.afford(price.total);
    server.book({ amount: -price.total, type: 'PURCHASE', reasonCode: 'PURCHASE', description: server.both('txScooterRent', { item: item.name, hours }), grossAmount: price.total, taxAmount: price.vatAmount, netAmount: price.basePrice });
    const vars = { item: item.name, hours, total: formatNumber(price.total, server.locale), buy: formatNumber(item.basePrice, server.locale), breakEven: Math.ceil(item.basePrice / perHour) };
    return { rental: { itemId: item.itemId, endsAt: server.iso(server.now() + server.hours(hours)) }, outcome: textOutcome(server, 'NEUTRAL', 'rent-vs-buy', 'outScooter', vars, -price.total) };
  });

  // ── Crafting ──
  server.route('recipes', ({ query }) => {
    const shop = shopById(query.locationId);
    return F.recipes.filter((r) => !shop || r.locationSpecialization === shop.specialization).map((r) => ({
      id: r.id, output: itemRef(server, r.outputItemId), inputs: r.inputs, cost: r.cost, locationSpecialization: r.locationSpecialization,
    }));
  });

  server.route('craft', ({ body }) => {
    const r = F.recipes.find((x) => x.id === body.recipeId);
    if (!r) throw new MockError('NOT_FOUND', body.recipeId);
    const inv = server.state.inventory;
    if (r.inputs.some((i) => (inv[i.itemId] ?? 0) < i.qty)) throw new MockError('CONFLICT', 'missing materials');
    server.afford(r.cost);
    for (const i of r.inputs) inv[i.itemId] -= i.qty;
    inv[r.outputItemId] = (inv[r.outputItemId] ?? 0) + 1;
    const item = itemById(r.outputItemId);
    const tx = server.book({ amount: -r.cost, type: 'FEE', reasonCode: 'CRAFTING', description: server.both('txCraft', { item: item.name }) });
    const vars = { item: item.name, cost: formatNumber(r.cost, server.locale) };
    return { item: { item: itemRef(server, item.itemId), qty: inv[item.itemId] }, transaction: server.txOut(tx), outcome: server.outcome(L().craft, vars, { coinsDelta: -r.cost }) };
  });

  // ── Time passing: bidders, ends of auctions, buyers of own offers, days of businesses ──
  server.onTick((now) => {
    const st = server.state;
    for (const a of st.auctions) {
      if (a.ended) continue;
      if (a.leader === 'player' && a.botAt && now > a.botAt) {
        a.botAt = null;
        const next = a.currentBid + a.minStep;
        if (next <= a.startingPrice * M.auctions.botLimit && server.random() < M.auctions.botChance) {
          a.currentBid = next;
          a.leader = 'bot';
          server.emit(EVENTS.AUCTION_UPDATED, { auction: auctionOut(server, a) });
          server.notify('AUCTION', 'noteOutbidTitle', 'noteOutbidBody', { label: a.label, bid: formatNumber(next, server.locale) }, a.id);
        }
      }
      if (now < a.endsAt) continue;
      if (a.leader === 'player' && st.player.coins >= a.currentBid) {
        const fixture = F.auctions.find((x) => x.id === a.id);
        server.book({ amount: -a.currentBid, type: 'PURCHASE', reasonCode: 'AUCTION_WON', description: server.both('txAuction', { label: a.label }) });
        st.businesses.push({ id: server.id('biz'), buildingId: a.buildingId, label: fixture.label, ideaId: null, leaseEndsAt: now + server.hours(a.leaseHours), dailyFees: 0, revenueToday: 0, settledAt: now });
        st.quests['quest-business'] = 'ACTIVE';
        server.notify('AUCTION', 'noteWonTitle', 'noteWonBody', { label: a.label }, a.id);
      } else if (a.leader === 'player') {
        server.notify('AUCTION', 'noteLostTitle', 'noteLostBody', { label: a.label }, a.id);
      }
      // A new auction of the same building for the next day.
      Object.assign(a, { currentBid: a.startingPrice, leader: null, endsAt: now + server.hours(DAY_HOURS), botAt: null });
      server.emit(EVENTS.AUCTION_UPDATED, { auction: auctionOut(server, a) });
    }
    st.rentals = st.rentals.filter((r) => r.endsAt > now);
    for (const o of st.offers) {
      if (!o.own || !o.stock || !rentalAt(server, o.locationId)) continue;
      const item = itemById(o.itemId);
      const fair = item.basePrice / o.basePrice; // > 1 cheap, < 1 too dear: fewer buyers
      if (server.random() > M.market.sellChance * Math.min(M.market.cheapBoost, fair ** M.market.priceElasticity)) continue;
      o.stock -= 1;
      server.book({ amount: o.basePrice, type: 'INCOME', reasonCode: 'SALE', description: server.both('txSale', { item: item.name }) });
      addTaxableIncome(server, o.basePrice);
      server.notify('REWARD', 'noteSoldTitle', 'noteSoldBody', { item: item.name, price: formatNumber(o.basePrice, server.locale) });
    }
    const step = server.hours(M.business.settleHours);
    for (const b of st.businesses) {
      const idea = b.ideaId && ideaOf(b.ideaId);
      if (idea && now - b.settledAt >= step) {
        b.settledAt = now;
        const share = M.business.settleHours / DAY_HOURS;
        const revenue = Math.round(server.between(idea.revenuePerDay) * share);
        const fees = Math.round(idea.dailyFees * share);
        if (revenue) server.book({ amount: revenue, type: 'INCOME', reasonCode: 'BUSINESS_REVENUE', description: server.both('txRevenue', { idea: idea.title }) });
        if (fees) server.book({ amount: -Math.min(fees, Math.max(0, st.player.coins)), type: 'FEE', reasonCode: 'BUSINESS_FEES', description: server.both('txFees', { idea: idea.title }) });
        b.revenueToday = revenue;
        if (revenue > fees) addTaxableIncome(server, revenue - fees);
        server.notify(revenue >= fees ? 'REWARD' : 'WARNING', 'noteBusinessTitle', 'noteBusinessBody', {
          idea: idea.title, revenue: formatNumber(revenue, server.locale), fees: formatNumber(fees, server.locale),
        }, b.id);
      }
      if (now > b.leaseEndsAt) {
        b.closed = true;
        if (b.ideaId) st.quests['quest-business'] = 'DONE';
        server.notify('INFO', 'noteLeaseTitle', 'noteLeaseBody', { label: b.label });
      }
    }
    st.businesses = st.businesses.filter((b) => !b.closed);
  });
}
