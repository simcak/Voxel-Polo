import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../../../src/config.js';
import { EVENTS } from '../../../shared/src/events.js';
import { SERVER_CONFIG } from '../../config.js';
import { createTestServer, guest, call, wsClient, waitUntil } from '../../test/helpers.js';
import { expectShape } from '../../test/shapes.js';

const MM = SERVER_CONFIG.matchmaking;
const QUICK_TARGET = 2;
const SIM_STEP = 0.25;
const MAX_STEPS = 20000;
const settings = (humansPerTeam) => ({ mode: 'ONLINE', arenaId: 'krakow', pitchSize: CONFIG.pitch.defaultSize, difficulty: 'hard', humansPerTeam });

async function online(server, name) {
  const g = await guest(server, name);
  const c = await wsClient(server);
  c.send({ t: EVENTS.HELLO, token: g.token });
  await waitUntil(() => server.ctx.hub.connectionsOf(g.player.id).length);
  return { ...g, c, api: (method, url, body) => call(server, method, url, { token: g.token, body }) };
}

test('validation: only ONLINE, known ids, an open connection', async () => {
  const server = await createTestServer({ listen: true });
  const g = await guest(server, 'Offline');
  assert.equal((await call(server, 'POST', '/matchmaking/join', { token: g.token, body: settings(1) })).body.error.code, 'CONFLICT');
  const p = await online(server, 'Anna');
  assert.equal((await p.api('POST', '/matchmaking/join', { ...settings(1), mode: 'SOLO' })).body.error.code, 'VALIDATION');
  assert.equal((await p.api('POST', '/matchmaking/join', { ...settings(1), arenaId: 'atlantis' })).body.error.code, 'VALIDATION');
  assert.equal((await p.api('POST', '/matchmaking/join', settings(7))).body.error.code, 'VALIDATION');
  const queued = (await p.api('POST', '/matchmaking/join', settings(3))).body.data;
  assert.deepEqual(queued, { status: 'QUEUED', queued: 1 });
  assert.deepEqual((await p.api('POST', '/matchmaking/leave')).body.data, { status: 'IDLE' });
  p.c.close();
  await server.close();
});

test('two people meet in one match; the prize is taxed income with match:prize', async () => {
  const target = CONFIG.match.targetScore;
  CONFIG.match.targetScore = QUICK_TARGET;
  const server = await createTestServer({ listen: true });
  try {
    const a = await online(server, 'Anna');
    const b = await online(server, 'Bara');
    await a.api('POST', '/matchmaking/join', settings(1));
    await b.api('POST', '/matchmaking/join', settings(1));
    const mm = server.ctx.services.matchmaking;
    mm.tick();
    const found = await a.c.waitFor(EVENTS.MATCH_FOUND);
    assert.equal(found.players.length, 2);
    assert.notEqual(found.players[0].team, found.players[1].team);
    const start = await b.c.waitFor('start');
    assert.equal(start.setup.phase, 'countdown');
    const [match] = mm.matches;
    for (let i = 0; i < MAX_STEPS && match.host.phase !== 'over'; i++) mm.tickMatches(SIM_STEP);
    assert.equal(match.host.phase, 'over');
    mm.tickMatches(SIM_STEP);
    const prize = await a.c.waitFor(EVENTS.MATCH_PRIZE);
    expectShape(prize.transaction, 'Transaction');
    assert.equal(prize.matchId, found.matchId);
    const t = prize.transaction;
    assert.equal(t.reasonCode, 'MATCH_PRIZE');
    assert.equal(t.grossAmount - t.taxAmount, t.netAmount);
    assert.ok(t.grossAmount >= MM.prize.loss);
    await b.c.waitFor(EVENTS.MATCH_PRIZE);
    mm.tickMatches(SIM_STEP); // no second prize
    for (let i = 0; i < MAX_STEPS && mm.matches.size; i++) mm.tickMatches(SIM_STEP);
    await a.c.waitFor('end');
    assert.equal(a.c.of(EVENTS.MATCH_PRIZE).length, 1);
    a.c.close();
    b.c.close();
  } finally {
    CONFIG.match.targetScore = target;
    await server.close();
  }
});

test('alone after maxWaitSec: bots fill the places', async () => {
  const server = await createTestServer({ listen: true });
  const a = await online(server, 'Anna');
  await a.api('POST', '/matchmaking/join', settings(2));
  server.ctx.services.matchmaking.tick();
  assert.equal(server.ctx.services.matchmaking.matches.size, 0);
  server.ctx.clock.advance(MM.maxWaitSec * 1000);
  server.ctx.services.matchmaking.tick();
  const found = await a.c.waitFor(EVENTS.MATCH_FOUND);
  assert.equal(found.players.length, 1);
  a.c.close();
  await server.close();
});
