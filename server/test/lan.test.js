// Regression: the LAN lobby works as it always did (hello → claim → start → begin with two pages), and a match of
// bots run by MatchHost plays to the end headless.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../../src/config.js';
import { teamSlots } from '../../src/net/protocol.js';
import { TEAM_IDS, matchTeams } from '../../src/world/Pitch.js';
import { MatchHost } from '../realtime/MatchHost.js';
import { createTestServer, wsClient } from './helpers.js';

const QUICK_TARGET = 3;          // points: a short headless match
const MAX_SIM_SECONDS = 1800;    // a match must end within this much simulated time
const STEP = 1 / 60;

test('LAN flow with two pages: hello → claim → start', async () => {
  const server = await createTestServer({ listen: true });
  try {
    const a = await wsClient(server);
    const b = await wsClient(server);
    await a.waitFor('welcome');
    a.send({ t: 'hello', name: 'Anna' });
    b.send({ t: 'hello', name: 'Bob 777 123 456' }); // looks like a phone number: refused, default name
    const lobby = await a.waitFor('lobby', (m) => m.players.length === 2);
    assert.equal(lobby.hostId, lobby.you, 'the first page to choose LAN is the host');
    const names = lobby.players.map((p) => p.name);
    assert.deepEqual(names, ['Anna', 'Player']);

    a.send({ t: 'options', options: { arena: 'krakow' } });
    const [slotA, slotB] = teamSlots();
    a.send({ t: 'claim', slot: { team: lobby.options.teams[0], ...slotA } });
    b.send({ t: 'claim', slot: { team: lobby.options.teams[1], ...slotB } });
    await a.waitFor('lobby', (m) => m.options.arena === 'krakow' && m.players.every((p) => p.slot));
    b.send({ t: 'start' }); // not the host: nothing
    a.send({ t: 'start' });
    const start = await a.waitFor('start');
    assert.equal(start.setup.phase, 'countdown');
    await b.waitFor('start');
    await a.waitFor('snap');
    a.close();
    b.close();
  } finally {
    await server.close();
  }
});

test('a match of bots plays to the end headless (MatchHost)', () => {
  const target = CONFIG.match.targetScore;
  CONFIG.match.targetScore = QUICK_TARGET;
  try {
    const host = new MatchHost({
      teams: matchTeams(TEAM_IDS[0], TEAM_IDS[1]), pitchSize: CONFIG.pitch.defaultSize, arena: 'krakow', difficulty: 'hard', humans: [],
    });
    let t = 0;
    while (host.phase !== 'over' && t < MAX_SIM_SECONDS) {
      host.tick(STEP);
      t += STEP;
    }
    assert.equal(host.phase, 'over', `the match ended (after ${t.toFixed(0)} s)`);
    assert.ok(Math.max(...Object.values(host.ctx.match.score)) >= QUICK_TARGET, 'a team reached the target');
    assert.ok(host.stats().length > 0);
    assert.deepEqual(host.results(), [], 'no people, no prizes');
  } finally {
    CONFIG.match.targetScore = target;
  }
});
