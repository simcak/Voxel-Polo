// ONLINE quick matches: everybody who asks for the same arena gets one line-up (balanced teams, bots for the rest),
// people come and go during the match. Plus seat picking and a match of bots.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../../src/config.js';
import { MSG, QUICK_PHASES, pickSeat } from '../../src/net/protocol.js';
import { arenaMatch } from '../../src/world/Pitch.js';
import { SERVER_CONFIG } from '../config.js';
import { MatchHost } from '../realtime/MatchHost.js';
import { page, startServer, waitUntil } from './helpers.js';

const [IDLE, GATHERING, RUNNING] = QUICK_PHASES;
const Q = SERVER_CONFIG.quick;
const ARENA = 'krakow';
const TEAMS = arenaMatch(ARENA).teams;
const QUICK_TARGET = 2;          // points: a short match
const BOT_STEP = 1 / 60;
const MAX_SIM_SECONDS = 1800;

const lineUp = (server) => server.hub.quick.list.find((q) => q.arena === ARENA);

test('four people asking for one arena make one match, two a team, bots for the rest; a latecomer and a leaver', async () => {
  const server = await startServer();
  const roles = ['striker', 'striker', 'warden', 'gunner'];
  const people = await Promise.all(roles.map((_, i) => page(server, { name: `P${i}` })));
  try {
    people.forEach((p, i) => p.send({ t: MSG.QUICK_JOIN, arena: ARENA, role: roles[i] }));
    await waitUntil(() => lineUp(server)?.seats.size === roles.length);
    const quick = lineUp(server);
    assert.equal(server.hub.quick.list.length, 1, 'one line-up, not two');
    assert.equal(quick.phase, GATHERING);
    for (const team of TEAMS) assert.equal([...quick.seats.values()].filter((s) => s.slot.team === team).length, 2, team);

    people.forEach((p) => p.send({ t: MSG.QUICK_READY, ready: true }));
    await waitUntil(() => quick.startsIn <= Q.readyDelaySec);
    quick.tick(Q.readyDelaySec);
    assert.equal(quick.phase, RUNNING);
    const starts = await Promise.all(people.map((p) => p.waitFor(MSG.START)));
    assert.equal(starts[0].setup.riders.filter((r) => r.owner !== null).length, roles.length);
    assert.deepEqual(starts[0].setup.teams, TEAMS);

    const late = await page(server, { name: 'Late' });
    const since = people[0].messages.length;
    late.send({ t: MSG.QUICK_JOIN, arena: ARENA, role: 'warden' });
    await late.waitFor(MSG.START);
    const joined = await people[0].waitFor(MSG.ROSTER, (m) => m.riders.length === roles.length + 1, since);
    assert.ok(joined.riders.some((r) => r.name === 'Late'), 'a latecomer takes over a bot');

    late.send({ t: MSG.LEAVE });
    await people[0].waitFor(MSG.ROSTER, (m) => m.riders.length === roles.length, since);
    late.close();

    for (const p of people) p.close();
    await waitUntil(() => !lineUp(server));
    assert.equal(quick.phase, IDLE, 'without people the line-up is gone');
  } finally {
    await server.close();
  }
});

test('another arena is another line-up; changing the role while gathering moves the seat', async () => {
  const server = await startServer();
  const a = await page(server, { name: 'Ann' });
  const b = await page(server, { name: 'Bob' });
  try {
    a.send({ t: MSG.QUICK_JOIN, arena: ARENA, role: 'striker' });
    b.send({ t: MSG.QUICK_JOIN, arena: 'meadow', role: 'striker' });
    await waitUntil(() => server.hub.quick.list.length === 2);
    a.send({ t: MSG.QUICK_JOIN, arena: ARENA, role: 'warden' });
    const state = await a.waitFor(MSG.QUICK, (m) => m.seats[0]?.role === 'warden');
    assert.equal(state.seats.length, 1);
  } finally {
    a.close();
    b.close();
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
    const host = new MatchHost({ ...arenaMatch(ARENA), humans: [] });
    let t = 0;
    while (host.phase !== 'over' && t < MAX_SIM_SECONDS) {
      host.tick(BOT_STEP);
      t += BOT_STEP;
    }
    assert.equal(host.phase, 'over', `the match ended (after ${t.toFixed(0)} s)`);
    assert.ok(Math.max(...Object.values(host.ctx.match.score)) >= QUICK_TARGET, 'a team reached the target');
    assert.ok(host.stats().length > 0);
    assert.deepEqual(host.roster(), [], 'no people');
  } finally {
    CONFIG.match.targetScore = target;
  }
});
