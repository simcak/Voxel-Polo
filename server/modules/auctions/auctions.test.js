import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DISTRICT_TIERS } from '../../../shared/src/constants.js';
import { SERVER_CONFIG } from '../../config.js';
import { hours } from '../../lib/clock.js';
import { housesOf, worldIds } from '../../lib/worldGeometry.js';
import { createTestServer, guest, call } from '../../test/helpers.js';
import { expectShape, expectShapes } from '../../test/shapes.js';

const AC = SERVER_CONFIG.auctions;
const START = SERVER_CONFIG.player.startingCoins;

async function setup() {
  const server = await createTestServer();
  const a = await guest(server, 'Anna');
  const b = await guest(server, 'Bara');
  const as = (g) => (method, url, body) => call(server, method, url, { token: g.token, body });
  return { server, a, b, A: as(a), B: as(b) };
}

test('bids: the minimum, the held amount, the refund of the outbid, the winner runs a business', async () => {
  const { server, a, b, A, B } = await setup();
  const { ctx } = server;
  const updates = [];
  ctx.bus.on('auction:updated', (x) => updates.push(x));
  const list = (await A('GET', '/auctions?worldId=krakow')).body.data;
  expectShapes(list, 'Auction');
  const auction = list.find((x) => x.buildingId === 'krakow:473');
  assert.equal((await A('POST', `/auctions/${auction.id}/bids`, { amount: auction.currentBid - 1 })).body.error.code, 'VALIDATION');
  await A('POST', `/auctions/${auction.id}/bids`, { amount: auction.currentBid });
  assert.equal(ctx.players.get(a.player.id).coins, START - auction.currentBid);
  assert.equal((await A('POST', `/auctions/${auction.id}/bids`, { amount: auction.currentBid + AC.minStep })).body.error.code, 'CONFLICT');
  assert.equal((await B('POST', `/auctions/${auction.id}/bids`, { amount: auction.currentBid })).body.error.code, 'VALIDATION', 'a step above the leader');
  const top = (await B('POST', `/auctions/${auction.id}/bids`, { amount: auction.currentBid + auction.minStep })).body.data;
  expectShape(top, 'Auction');
  assert.equal(ctx.players.get(a.player.id).coins, START, 'the outbid got the bid back');
  assert.deepEqual((await A('GET', '/wallet/transactions')).body.data.slice(0, 2).map((t) => t.reasonCode), ['AUCTION_REFUND', 'AUCTION_BID']);
  assert.equal(updates.length, 2);

  ctx.clock.advance(hours(AC.durationHours));
  ctx.services.auctions.settle();
  assert.equal((await A('GET', '/auctions?worldId=krakow')).body.data.some((x) => x.id === auction.id), false);
  const businesses = (await B('GET', '/businesses')).body.data;
  expectShapes(businesses, 'Business');
  assert.equal(businesses[0].buildingId, 'krakow:473');
  assert.equal((await B('GET', '/quests')).body.data.find((q) => q.id === 'quest-business').status, 'DONE');
  await server.close();
});

test('a round puts up real houses of every city, priced by their district', async () => {
  const { server, A } = await setup();
  const before = (await A('GET', '/auctions')).body.data.length;
  server.ctx.services.auctions.tick();
  const after = (await A('GET', '/auctions')).body.data;
  assert.equal(after.length, before + AC.perWorld * worldIds().length);
  for (const x of after) {
    const [worldId, index] = x.buildingId.split(':');
    const h = housesOf(worldId)[Number(index)];
    assert.ok(Math.hypot(x.position.x - h.x, x.position.z - h.z) <= SERVER_CONFIG.market.houseMarkerTolerance, x.buildingId);
    const d = Math.hypot(h.x, h.z);
    assert.equal(x.districtTier, DISTRICT_TIERS.find((t) => d <= t.maxDistance).tier);
  }
  server.ctx.services.auctions.tick();
  assert.equal((await A('GET', '/auctions')).body.data.length, after.length, 'the next round waits intervalHours');
  await server.close();
});

test('a business: pick an idea, a day of revenue (taxed later) and fees, the lease ends', async () => {
  const { server, b, A, B } = await setup();
  const { ctx } = server;
  const auction = (await A('GET', '/auctions?worldId=krakow')).body.data[0];
  await B('POST', `/auctions/${auction.id}/bids`, { amount: auction.currentBid });
  ctx.clock.advance(hours(AC.durationHours));
  ctx.services.auctions.settle();
  const [business] = (await B('GET', '/businesses')).body.data;
  assert.ok(!('ideaId' in business), 'no idea picked yet');
  const ideas = (await B('GET', '/businesses/ideas')).body.data;
  expectShapes(ideas, 'BusinessIdea');
  const idea = ideas.find((i) => i.risk === 'LOW');
  const picked = (await B('POST', `/businesses/${business.id}/idea`, { ideaId: idea.id })).body.data;
  expectShape(picked.outcome, 'DecisionOutcome');
  assert.equal(picked.outcome.coinsDelta, -idea.startCost, 'the start cost is explained');
  const chosen = picked.business;
  expectShape(chosen, 'Business');
  assert.deepEqual([chosen.ideaId, chosen.dailyFees], [idea.id, idea.dailyFees]);
  assert.equal((await B('POST', `/businesses/${business.id}/idea`, { ideaId: idea.id })).body.error.code, 'CONFLICT');

  ctx.clock.advance(hours(SERVER_CONFIG.businesses.dayHours));
  ctx.services.businesses.tick();
  const reasons = (await B('GET', '/wallet/transactions')).body.data.map((t) => t.reasonCode);
  assert.ok(reasons.includes('BUSINESS_REVENUE') && reasons.includes('BUSINESS_FEES'));
  assert.ok((await B('GET', '/taxes')).body.data.taxDebt > 0, 'revenue makes a tax liability');
  assert.equal((await B('GET', '/businesses')).body.data.length, 0, 'the lease of one business day ended');
  assert.ok(ctx.players.get(b.player.id));
  await server.close();
});
