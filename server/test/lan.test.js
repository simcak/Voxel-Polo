// The LAN lobby: a host and places, the host's match for everybody with a place, people coming and going during it,
// and back to the lobby afterwards.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../../src/config.js';
import { MSG } from '../../src/net/protocol.js';
import { page, startServer, waitUntil } from './helpers.js';

const STEP = 0.25;               // s per fast-forward tick (the match catches up at most this much at once)
const MAX_TICKS = 4000;

/** Ticks the lobby until `done()` (the server's own clock runs as well). */
async function fastForward(room, done) {
  for (let i = 0; i < MAX_TICKS && !done(); i++) {
    room.tick(STEP);
    if (i % 50 === 0) await new Promise((r) => setImmediate(r));
  }
  await waitUntil(done);
}

test('host, places, options, a match with names and skins, leaving and taking over a bot, back to the lobby', async () => {
  const server = await startServer();
  const room = server.hub.lan;
  const host = await page(server, { name: 'Host', skinId: 'GOLD', gear: { engine: 'turbo', wings: 'fins' } });
  const guest = await page(server, { name: 'Guest' });
  try {
    host.send({ t: MSG.LAN_JOIN });
    guest.send({ t: MSG.LAN_JOIN });
    const lobby = await guest.waitFor(MSG.LOBBY, (m) => m.players.length === 2);
    assert.equal(lobby.hostId, host.you, 'the first one is the host');

    guest.send({ t: MSG.LAN_OPTIONS, options: { arena: 'colosseum' } });
    host.send({ t: MSG.LAN_OPTIONS, options: { arena: 'meadow', pitchSize: 'small', difficulty: 'easy', teams: ['aurora', 'bocal'] } });
    const set = await guest.waitFor(MSG.LOBBY, (m) => m.options.arena === 'meadow');
    assert.deepEqual([set.options.pitchSize, set.options.teams.join()], ['small', 'aurora,bocal'], 'only the host sets the match');

    host.send({ t: MSG.LAN_CLAIM, slot: { team: 'aurora', role: 'striker', index: 0 } });
    guest.send({ t: MSG.LAN_CLAIM, slot: { team: 'aurora', role: 'striker', index: 0 } });
    guest.send({ t: MSG.LAN_CLAIM, slot: { team: 'bocal', role: 'warden', index: 0 } });
    await guest.waitFor(MSG.LOBBY, (m) => m.players.every((p) => p.slot));
    assert.equal(room.members.get(guest.you).slot.team, 'bocal', 'a taken place stays taken');

    guest.send({ t: MSG.LAN_START });
    host.send({ t: MSG.LAN_START });
    const [a, b] = await Promise.all([host.waitFor(MSG.START), guest.waitFor(MSG.START)]);
    assert.equal(a.setup.arena, 'meadow');
    const hostRider = b.setup.riders.find((r) => r.owner === host.you);
    assert.deepEqual([hostRider.name, hostRider.skinId], ['Host', 'GOLD'], 'others see your name and skin');
    assert.deepEqual([hostRider.gear.engine, hostRider.gear.wings], ['turbo', 'fins'], '…and your parts');
    assert.equal(room.run.host.riderOf(host.you).perf.speed, 1 + CONFIG.garage.perPip.speed, 'the server flies them too');
    await guest.waitFor(MSG.SNAP);

    const since = host.messages.length;
    guest.send({ t: MSG.LEAVE });
    const roster = await host.waitFor(MSG.ROSTER, () => true, since);
    assert.deepEqual(roster.riders.map((r) => r.name), ['Host'], 'a bot flies on with the guest\'s rider');
    const again = guest.messages.length;
    guest.send({ t: MSG.LAN_CLAIM, slot: { team: 'bocal', role: 'gunner', index: 1 } });
    const back = await guest.waitFor(MSG.START, () => true, again);
    assert.equal(back.setup.riders.find((r) => r.owner === guest.you).role, 'gunner', 'a claim during the match takes over that bot');

    room.run.host.ctx.match.finish('target');
    await fastForward(room, () => !room.run);
    await Promise.all([host.waitFor(MSG.END), guest.waitFor(MSG.END)]);
    const after = await host.waitFor(MSG.LOBBY, (m) => !m.running && m.players.every((p) => p.slot));
    assert.equal(after.players.length, 2, 'everybody is back in the lobby, in their places');
  } finally {
    host.close();
    guest.close();
    await server.close();
  }
});

test('the host leaves: the next one hosts; the last one out ends the match', async () => {
  const server = await startServer();
  const room = server.hub.lan;
  const a = await page(server, { name: 'Ann' });
  const b = await page(server, { name: 'Bob' });
  try {
    a.send({ t: MSG.LAN_JOIN });
    b.send({ t: MSG.LAN_JOIN });
    a.send({ t: MSG.LAN_CLAIM, slot: { team: room.options.teams[0], role: 'striker', index: 0 } });
    await waitUntil(() => room.members.get(a.you)?.slot);
    a.send({ t: MSG.LAN_START });
    await a.waitFor(MSG.START);
    a.close();
    await b.waitFor(MSG.LOBBY, (m) => m.hostId === b.you && !m.running);
    assert.equal(room.run, null);
  } finally {
    b.close();
    await server.close();
  }
});
