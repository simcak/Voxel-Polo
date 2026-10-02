import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CHALLENGE_PROOF } from '../../../shared/src/constants.js';
import { EVENTS } from '../../../shared/src/events.js';
import { SERVER_CONFIG } from '../../config.js';
import { hours } from '../../lib/clock.js';
import { maxRoamSpeed } from '../../lib/worldGeometry.js';
import { createTestServer, guest, call, wsClient, waitUntil } from '../../test/helpers.js';
import { expectShapes } from '../../test/shapes.js';
import { checkRun } from './verify.js';

const CH = SERVER_CONFIG.challenges;
const SPEED = 30;          // m/s: a good, possible flight
const MS = 1000;

/** A flight at constant speed from the start through every ring, sampled at CHALLENGE_PROOF.sampleHz. */
function flight(ch, speed = SPEED) {
  const points = [ch.position, ...ch.rings.map((r) => r.position)];
  const ringTimesMs = [];
  const samples = [];
  let t = 0;
  const step = MS / CHALLENGE_PROOF.sampleHz;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const leg = (Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) / speed) * MS;
    for (let s = Math.ceil(t / step) * step; s < t + leg; s += step) {
      const k = (s - t) / leg;
      samples.push([s, a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k, a.z + (b.z - a.z) * k]);
    }
    t += leg;
    ringTimesMs.push(Math.round(t));
    samples.push([Math.round(t), b.x, b.y, b.z]);
  }
  return { timeMs: Math.round(t), ringTimesMs, samples };
}

test('verify: a possible flight holds; too fast, a missed ring, a foreign token do not', async () => {
  const server = await createTestServer();
  const ch = server.ctx.content.index.challenge.get('krk-rings-wawel');
  const max = maxRoamSpeed(ch.worldId) * (1 + CH.speedTolerance);
  const f = flight(ch);
  const run = { challenge_id: ch.id, started_at: 0, used: 0 };
  const check = (over = {}) => checkRun({ challenge: ch, run, timeMs: f.timeMs, proof: f, now: f.timeMs, maxSpeed: max, tolerance: CH, ...over });
  assert.equal(check(), null);
  assert.equal(check({ run: null }), 'token');
  assert.equal(check({ run: { ...run, used: 1 } }), 'token');
  assert.equal(check({ now: f.timeMs / 2 }), 'faster than the clock');
  const fast = flight(ch, max * 2);
  assert.ok(['too fast', 'shorter than the route', 'too few samples'].includes(check({ timeMs: fast.timeMs, proof: fast, now: fast.timeMs })));
  const missed = { ...f, samples: f.samples.map(([t, x, y, z]) => [t, x + 50, y, z]) };
  assert.match(check({ proof: missed }), /missed ring/);
  const shuffled = { ...f, ringTimesMs: [...f.ringTimesMs].reverse() };
  assert.equal(check({ proof: shuffled }), 'ring order');
  await server.close();
});

test('rings: challenge:start over realtime, an accepted attempt pays once and makes the leaderboard', async () => {
  const server = await createTestServer({ listen: true });
  const g = await guest(server);
  const api = (method, url, body) => call(server, method, url, { token: g.token, body });
  const list = (await api('GET', '/challenges?worldId=krakow')).body.data;
  expectShapes(list, 'Challenge');
  const ch = server.ctx.content.index.challenge.get('krk-rings-wawel');
  const c = await wsClient(server);
  c.send({ t: EVENTS.HELLO, token: g.token });
  c.send({ t: EVENTS.CHALLENGE_START, challengeId: ch.id });
  const started = await c.waitFor(EVENTS.CHALLENGE_STARTED);
  const f = flight(ch);
  server.ctx.clock.advance(f.timeMs);
  const res = (await api('POST', `/challenges/${ch.id}/attempts`, { timeMs: f.timeMs, proof: { token: started.token, ringTimesMs: f.ringTimesMs, samples: f.samples } })).body.data;
  assert.equal(res.accepted, true);
  assert.equal(res.rank, 1);
  assert.equal(res.transaction.grossAmount, ch.reward);
  expectShapes(res.leaderboard, 'LeaderboardEntry');
  assert.notEqual(res.leaderboard[0].nickname, 'Tester', 'the leaderboard shows generated nicknames');
  const again = (await api('POST', `/challenges/${ch.id}/attempts`, { timeMs: f.timeMs, proof: { token: started.token, ringTimesMs: f.ringTimesMs, samples: f.samples } })).body.data;
  assert.equal(again.accepted, false, 'a token counts once');
  assert.equal((await api('GET', '/quests')).body.data.find((q) => q.id === 'quest-rings').status, 'DONE');
  expectShapes((await api('GET', `/leaderboards/${ch.id}`)).body.data, 'LeaderboardEntry');
  c.close();
  await server.close();
});

test('discovery: flying close to the Dragon\'s Den is enough', async () => {
  const server = await createTestServer({ listen: true });
  const g = await guest(server);
  const ch = server.ctx.content.index.challenge.get('krk-discovery-dragon');
  const c = await wsClient(server);
  c.send({ t: EVENTS.HELLO, token: g.token });
  c.send({ t: EVENTS.WORLD_JOIN, worldId: 'krakow' });
  await c.waitFor(EVENTS.WORLD_ROSTER);
  c.send({ t: EVENTS.PLAYER_MOVE, p: [ch.position.x, ch.position.y + 1, ch.position.z], r: [0, 0], v: [0, 0, 0] });
  const note = await c.waitFor(EVENTS.NOTIFICATION, (m) => m.notification.refId === ch.id);
  assert.equal(note.notification.kind, 'REWARD');
  await waitUntil(() => server.ctx.players.get(g.player.id).coins > SERVER_CONFIG.player.startingCoins);
  c.close();
  await server.close();
});

test('logic: the puzzle moves and changes with time; its NPC asks today\'s puzzle', async () => {
  const server = await createTestServer();
  const g = await guest(server);
  const api = (method, url, body) => call(server, method, url, { token: g.token, body });
  const ch = server.ctx.content.index.challenge.get('krk-logic-barbican');
  const before = (await api('GET', '/challenges?worldId=krakow')).body.data.find((x) => x.id === ch.id);
  assert.ok(before.activeUntil);
  assert.equal(before.label, ch.label.cs, 'named in the player\'s language');
  assert.equal(before.npcId, 'barbican-guard', 'the puzzle is a dialogue with this NPC');
  const first = (await api('POST', '/dialogues', { npcId: 'barbican-guard' })).body.data;
  server.ctx.clock.advance(hours(ch.activeHours));
  server.ctx.services.challenges.rotate();
  const after = (await api('GET', '/challenges?worldId=krakow')).body.data.find((x) => x.id === ch.id);
  assert.notDeepEqual(after.position, before.position);
  const pois = (await api('GET', '/map/pois?worldId=krakow')).body.data;
  assert.deepEqual(pois.find((p) => p.refId === ch.id).position, after.position);
  const puzzles = server.ctx.content.logicPuzzles[ch.id] ?? [];
  if (puzzles.length) assert.notEqual((await api('POST', '/dialogues', { npcId: 'barbican-guard' })).body.data.scenarioId, first.scenarioId);
  await server.close();
});

test('map: places of the content and the open auctions', async () => {
  const server = await createTestServer();
  const g = await guest(server);
  const pois = (await call(server, 'GET', '/map/pois?worldId=krakow', { token: g.token })).body.data;
  expectShapes(pois, 'MapPoi');
  const auctions = (await call(server, 'GET', '/auctions?worldId=krakow', { token: g.token })).body.data;
  assert.equal(pois.filter((p) => p.kind === 'AUCTION').length, auctions.length);
  assert.ok(pois.some((p) => p.kind === 'ARENA') && pois.every((p) => p.worldId === 'krakow'));
  await server.close();
});
