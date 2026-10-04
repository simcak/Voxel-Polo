// The arena of a city: people sign up, play one match together (bots fill the rest), come and go during it, and are
// back in the world where their riders were; the prize is taxed income. Plus seat picking and a match of bots.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ARENA_PHASES } from '../../shared/src/constants.js';
import { EVENTS } from '../../shared/src/events.js';
import { CONFIG } from '../../src/config.js';
import { pickSeat } from '../../src/net/protocol.js';
import { arenaMatch } from '../../src/world/Pitch.js';
import { SERVER_CONFIG } from '../config.js';
import { createTestServer, guest, waitUntil, wsClient } from '../test/helpers.js';
import { expectShape } from '../test/shapes.js';
import { MatchHost } from './MatchHost.js';

const [IDLE, GATHERING, RUNNING] = ARENA_PHASES;
const A = SERVER_CONFIG.arena;
const WORLD = 'krakow';
const TEAMS = arenaMatch(WORLD).teams;
const IN_ARENA = [0, 10, 0];       // world metres: over the centre spot, under the roof
const QUICK_TARGET = 2;            // points: a short match
const SIM_STEP = 0.25;             // s per fast-forward tick
const MAX_STEPS = 20000;
const BOT_STEP = 1 / 60;
const MAX_SIM_SECONDS = 1800;

/** A signed-in page flying in the arena of Kraków. */
async function player(server, name) {
  const g = await guest(server, name);
  const c = await wsClient(server);
  c.send({ t: EVENTS.HELLO, token: g.token });
  c.send({ t: EVENTS.WORLD_JOIN, worldId: WORLD });
  c.send({ t: EVENTS.PLAYER_MOVE, p: IN_ARENA, r: [0, 0], v: [0, 0, 0] });
  await c.waitFor(EVENTS.ARENA_STATE);
  await waitUntil(() => server.ctx.hub.positionOf(g.player.id, WORLD));
  return { id: g.player.id, c };
}

/** Signs `people` up as `roles` and lets the countdown run out. */
async function lineUp(server, roles) {
  const people = [];
  for (const [i, role] of roles.entries()) {
    const p = await player(server, `P${i}`);
    p.c.send({ t: EVENTS.ARENA_JOIN, role });
    people.push(p);
  }
  const arena = server.ctx.hub.worlds.get(WORLD).arena;
  await waitUntil(() => arena.seats.size === roles.length);
  arena.tick(A.startDelaySec, 0);
  return { arena, people };
}

const closeAll = (people) => people.forEach((p) => p.c.close());

test('four people in the arena make one match, two a team, bots for the rest', async () => {
  const server = await createTestServer({ listen: true });
  const { arena, people } = await lineUp(server, ['striker', 'striker', 'warden', 'gunner']);
  try {
    assert.equal(arena.phase, RUNNING);
    const starts = await Promise.all(people.map((p) => p.c.waitFor('start')));
    const started = Date.now(); // snapshots sent before this may still show the players in the world
    const ids = new Set(starts.map((s) => s.matchId));
    assert.equal(ids.size, 1, 'one match for everybody');
    assert.equal(starts[0].setup.riders.filter((r) => r.owner !== null).length, 4, 'four riders of people');
    assert.ok(starts[0].setup.riders.filter((r) => r.owner === null).every((r) => r.name === null), 'bots come without a name');
    const seats = [...arena.seats.values()];
    for (const team of TEAMS) assert.equal(seats.filter((s) => s.team === team).length, 2, `two on ${team}`);
    const { t, ...state } = await people[0].c.waitFor(EVENTS.ARENA_STATE, (m) => m.phase === RUNNING);
    assert.equal(t, EVENTS.ARENA_STATE);
    expectShape(state, 'ArenaState');
    state.seats.forEach((s) => expectShape(s, 'ArenaSeat'));
    assert.ok(state.seats.every((s) => Number.isInteger(s.riderId)));
    const snap = await people[0].c.waitFor(EVENTS.WORLD_SNAPSHOT, (m) => m.at > started);
    assert.ok(!snap.players.some(([id]) => people.some((p) => p.id === id)), 'players in the match are out of the world snapshot');
  } finally {
    closeAll(people);
    await server.close();
  }
});

test('a latecomer takes over a bot on the team with fewer people', async () => {
  const server = await createTestServer({ listen: true });
  const { arena, people } = await lineUp(server, ['striker', 'striker', 'warden']);
  try {
    const [first] = await Promise.all(people.map((p) => p.c.waitFor('start')));
    const late = await player(server, 'Late');
    people.push(late);
    late.c.send({ t: EVENTS.ARENA_JOIN, role: 'gunner' });
    const start = await late.c.waitFor('start');
    assert.equal(start.matchId, first.matchId, 'the running match');
    const seat = arena.seats.get(late.id);
    assert.equal(seat.team, TEAMS[1], 'the team with fewer people');
    const rider = arena.match.ctx.riders.find((r) => r.id === seat.riderId);
    assert.equal(rider.controller, 'remote');
  } finally {
    closeAll(people);
    await server.close();
  }
});

test('leaving the match: a bot flies on, the player is back in the world where the rider was', async () => {
  const server = await createTestServer({ listen: true });
  const { arena, people } = await lineUp(server, ['striker', 'gunner']);
  const [stays, goes] = people;
  try {
    await goes.c.waitFor('start');
    const rider = arena.match.ctx.riders.find((r) => r.id === arena.seats.get(goes.id).riderId);
    goes.c.send({ t: EVENTS.ARENA_LEAVE });
    await waitUntil(() => !arena.seats.has(goes.id));
    const at = rider.pos.clone(); // the rider flies on between the message and its handling: take it as it was left
    assert.equal(rider.controller, 'ai', 'a bot took over');
    const snap = await stays.c.waitFor(EVENTS.WORLD_SNAPSHOT, (m) => m.players.some(([id]) => id === goes.id));
    const [, x, , z] = snap.players.find(([id]) => id === goes.id);
    const spawn = server.ctx.hub.worlds.get(WORLD).region.spawnAt;
    assert.ok(Math.hypot(x - at.x, z - at.z) < 1, 'where the rider was');
    assert.ok(Math.hypot(x - spawn.x, z - spawn.z) > 100, 'not back at the square');
    assert.equal(arena.phase, RUNNING, 'the match goes on for the other');
  } finally {
    closeAll(people);
    await server.close();
  }
});

test('the end: a taxed prize for each, back in the world at the arena, the arena idle', async () => {
  const target = CONFIG.match.targetScore;
  CONFIG.match.targetScore = QUICK_TARGET;
  const server = await createTestServer({ listen: true });
  const { arena, people } = await lineUp(server, ['striker', 'striker']);
  try {
    await Promise.all(people.map((p) => p.c.waitFor('start')));
    const match = arena.match;
    for (let i = 0; i < MAX_STEPS && arena.phase === RUNNING; i++) arena.tick(SIM_STEP, 0);
    assert.equal(arena.phase, IDLE, 'the arena is idle again');
    assert.equal(match.phase, 'over');
    for (const p of people) {
      const prize = await p.c.waitFor(EVENTS.MATCH_PRIZE);
      const t = prize.transaction;
      expectShape(t, 'Transaction');
      assert.equal(t.reasonCode, 'MATCH_PRIZE');
      assert.equal(t.grossAmount - t.taxAmount, t.netAmount);
      await p.c.waitFor('end');
      assert.equal(p.c.of(EVENTS.MATCH_PRIZE).length, 1, 'one prize');
      const pos = server.ctx.hub.positionOf(p.id, WORLD);
      assert.ok(server.ctx.hub.worlds.get(WORLD).region.inArena({ x: pos[0], y: pos[1], z: pos[2] }), 'still at the arena');
    }
  } finally {
    CONFIG.match.targetScore = target;
    closeAll(people);
    await server.close();
  }
});

test('a closed page gives its seat up; without seats the arena is idle', async () => {
  const server = await createTestServer({ listen: true });
  const p = await player(server, 'Solo');
  try {
    p.c.send({ t: EVENTS.ARENA_JOIN, role: 'striker' });
    const arena = server.ctx.hub.worlds.get(WORLD).arena;
    await waitUntil(() => arena.phase === GATHERING);
    p.c.send({ t: EVENTS.ARENA_READY, ready: true });
    await waitUntil(() => arena.startsIn <= A.readyDelaySec);
    p.c.close();
    await waitUntil(() => arena.phase === IDLE);
    assert.equal(arena.seats.size, 0);
  } finally {
    await server.close();
  }
});

test('pickSeat: balanced teams, the role when it is free, else the first free place', () => {
  const [a, b] = TEAMS;
  const seat = (team, role, index) => ({ team, role, index });
  const cases = [
    { seats: [], role: 'warden', want: seat(a, 'warden', 0) },
    { seats: [seat(a, 'striker', 0)], role: 'striker', want: seat(b, 'striker', 0) },
    { seats: [seat(a, 'warden', 0), seat(b, 'warden', 0)], role: 'warden', want: seat(a, 'striker', 0) },
    { seats: [seat(a, 'striker', 0), seat(a, 'striker', 1)], role: 'striker', want: seat(b, 'striker', 0) },
    { seats: [seat(a, 'gunner', 0), seat(b, 'gunner', 0)], role: 'gunner', want: seat(a, 'gunner', 1) },
  ];
  for (const { seats, role, want } of cases) assert.deepEqual(pickSeat(seats, TEAMS, role), want, JSON.stringify({ seats, role }));
  const full = TEAMS.flatMap((team) => Object.entries(CONFIG.lineup).flatMap(([role, n]) => Array.from({ length: n }, (_, index) => seat(team, role, index))));
  assert.equal(pickSeat(full, TEAMS, 'striker'), null, 'a full line-up');
});

test('a match of bots plays to the end headless (MatchHost)', () => {
  const target = CONFIG.match.targetScore;
  CONFIG.match.targetScore = QUICK_TARGET;
  try {
    const host = new MatchHost({ ...arenaMatch(WORLD), humans: [] });
    let t = 0;
    while (host.phase !== 'over' && t < MAX_SIM_SECONDS) {
      host.tick(BOT_STEP);
      t += BOT_STEP;
    }
    assert.equal(host.phase, 'over', `the match ended (after ${t.toFixed(0)} s)`);
    assert.ok(Math.max(...Object.values(host.ctx.match.score)) >= QUICK_TARGET, 'a team reached the target');
    assert.ok(host.stats().length > 0);
    assert.deepEqual(host.results(), [], 'no people, no prizes');
  } finally {
    CONFIG.match.targetScore = target;
  }
});
