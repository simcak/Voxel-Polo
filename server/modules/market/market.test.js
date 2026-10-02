import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TAX_RATES } from '../../../shared/src/constants.js';
import { SERVER_CONFIG } from '../../config.js';
import { createTestServer, guest, call } from '../../test/helpers.js';
import { expectShape, expectShapes } from '../../test/shapes.js';

const START = SERVER_CONFIG.player.startingCoins;
const PRICE = 77;

async function setup() {
  const server = await createTestServer();
  const a = await guest(server, 'Anna');
  const b = await guest(server, 'Bara');
  const as = (g) => (method, url, body) => call(server, method, url, { token: g.token, body });
  return { server, a, b, A: as(a), B: as(b) };
}

test('places and offers carry no seller and no official flag', async () => {
  const { server, A } = await setup();
  const places = (await A('GET', '/market/locations?worldId=krakow')).body.data;
  expectShapes(places, 'ShopLocation');
  assert.ok(places.every((p) => p.worldId === 'krakow'));
  assert.equal((await A('GET', '/market/locations?worldId=atlantis')).body.error.code, 'VALIDATION');
  const offers = (await A('GET', '/market/locations/krk-sukiennice/offers')).body.data;
  expectShapes(offers, 'MarketOffer');
  for (const o of offers) {
    expectShape(o.item, 'ItemRef');
    expectShape(o.price, 'PriceBreakdown');
  }
  await server.close();
});

test('a purchase pays price, VAT and fee, explains the receipt; a bogus product teaches a lesson', async () => {
  const { server, A, a } = await setup();
  const offer = (await A('GET', '/market/locations/krk-sukiennice/offers')).body.data.find((o) => o.item.itemId === 'skin-mint');
  const r = (await A('POST', `/market/offers/${offer.id}/buy`, {})).body.data;
  expectShape(r.transaction, 'Transaction');
  assert.equal(r.outcome.lessonId, 'vat-on-purchase');
  assert.equal(offer.price.vatAmount, Math.round(offer.price.basePrice * TAX_RATES.VAT));
  assert.equal(server.ctx.players.get(a.player.id).coins, START - offer.price.total);
  assert.equal(r.offer.stock, offer.stock - 1);
  const reasons = (await A('GET', '/wallet/transactions')).body.data.slice(0, 3).map((t) => t.reasonCode).sort();
  assert.deepEqual(reasons, ['MARKET_FEE', 'PURCHASE', 'VAT']);

  const chip = (await A('GET', '/market/locations/krk-kleparz/offers')).body.data.find((o) => o.item.itemId === 'part-miracle-chip');
  const scam = (await A('POST', `/market/offers/${chip.id}/buy`, {})).body.data;
  assert.equal(scam.outcome.verdict, 'BAD');
  assert.equal(scam.outcome.alternativePaths.length, 2);
  await server.close();
});

test('renting a scooter: hours × a share of its price, with VAT, compared with buying', async () => {
  const { server, A, a } = await setup();
  const item = server.ctx.content.index.item.get('scooter-city');
  const hours = 3;
  const r = (await A('POST', `/market/scooters/${item.itemId}/rent`, { hours })).body.data;
  expectShape(r.rental, 'ScooterRental');
  expectShape(r.outcome, 'DecisionOutcome');
  const base = Math.round(item.basePrice * SERVER_CONFIG.market.scooterHourShare) * hours;
  const total = base + Math.round(base * TAX_RATES.VAT);
  assert.equal(r.outcome.coinsDelta, -total);
  assert.equal(server.ctx.players.get(a.player.id).coins, START - total);
  assert.equal(r.outcome.lessonId, 'rent-vs-buy');
  const reasons = (await A('GET', '/wallet/transactions')).body.data.slice(0, 2).map((t) => t.reasonCode).sort();
  assert.deepEqual(reasons, ['PURCHASE', 'VAT']);
  assert.equal((await A('POST', '/market/scooters/skin-mint/rent', { hours })).body.error.code, 'NOT_FOUND', 'only scooters');
  assert.equal((await A('POST', `/market/scooters/${item.itemId}/rent`, { hours: 0 })).body.error.code, 'VALIDATION');
  await server.close();
});

test('a player sells at a rented place; the buyer never learns who; the sale is taxed later', async () => {
  const { server, A, B, a } = await setup();
  const offer = { locationId: 'krk-sukiennice', itemId: 'part-paint', qty: 2, basePrice: PRICE };
  assert.equal((await A('POST', '/market/offers', offer)).body.error.code, 'CONFLICT', 'rent first');
  const rent = (await A('POST', '/market/locations/krk-sukiennice/rent')).body.data;
  expectShape(rent.rental, 'Rental');
  assert.equal(rent.outcome.lessonId, 'rent-costs');
  const created = (await A('POST', '/market/offers', offer)).body.data;
  expectShape(created, 'MarketOffer');
  assert.equal((await A('POST', `/market/offers/${created.id}/buy`, {})).body.error.code, 'CONFLICT', 'not from yourself');
  const coins = server.ctx.players.get(a.player.id).coins;
  const bought = (await B('POST', `/market/offers/${created.id}/buy`, { qty: 2 })).body.data;
  assert.equal(bought.offer.stock, 0);
  assert.equal(server.ctx.players.get(a.player.id).coins, coins + 2 * PRICE, 'the seller gets the price (gross)');
  assert.equal((await A('GET', '/taxes')).body.data.taxDebt, Math.round(2 * PRICE * TAX_RATES.INCOME));
  await server.close();
});
