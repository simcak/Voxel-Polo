// Two pages in the open world: roster, snapshot (time of day, mode), emotes and their cooldown, dropped unknown and
// impossible messages.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EVENTS } from '../../shared/src/events.js';
import { REALTIME, RIDER_MODES } from '../../shared/src/constants.js';
import { CONFIG } from '../../src/config.js';
import { createTestServer, guest, wsClient, waitUntil } from '../test/helpers.js';
import { expectShapes } from '../test/shapes.js';

const SETTLE_MS = 150;
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

async function twoPlayers() {
  const server = await createTestServer({ listen: true });
  const a = await guest(server, 'Anna');
  const b = await guest(server, 'Bara');
  const ca = await wsClient(server);
  const cb = await wsClient(server);
  ca.send({ t: EVENTS.HELLO, token: a.token });
  cb.send({ t: EVENTS.HELLO, token: b.token });
  ca.send({ t: EVENTS.WORLD_JOIN, worldId: 'krakow' });
  cb.send({ t: EVENTS.WORLD_JOIN, worldId: 'krakow' });
  return { server, a, b, ca, cb };
}

test('roster and snapshot show both players with generated nicknames only', async () => {
  const { server, a, b, ca, cb } = await twoPlayers();
  const roster = await ca.waitFor(EVENTS.WORLD_ROSTER, (m) => m.players.length === 2);
  expectShapes(roster.players, 'WorldPlayer');
  const names = roster.players.map((p) => p.nickname);
  assert.ok(!names.includes('Anna') && !names.includes('Bara'), 'own names never go to others');
  assert.ok(names.includes(a.player.publicNickname), 'the player knows the name others see (Player.publicNickname)');
  const region = server.ctx.hub.worlds.get('krakow').region;
  const p = [region.spawnAt.x, region.spawnAt.y, region.spawnAt.z];
  cb.send({ t: EVENTS.PLAYER_MOVE, p, r: [1, 0], v: [0, 0, 0] });
  try {
    const snap = await ca.waitFor(EVENTS.WORLD_SNAPSHOT, (m) => m.players.some((x) => x[0] === b.player.id && x[4] === 1));
    assert.equal(typeof snap.at, 'number');
    assert.ok(snap.dt >= 0 && snap.dt < 1, `the time of day ${snap.dt}`);
    assert.equal(snap.players[0].length, 7, 'id, position, yaw, pitch and the mode');
    assert.equal(snap.players[0][6], RIDER_MODES.indexOf('fly'));
    assert.ok(snap.players.some((x) => x[0] === a.player.id));
  } finally {
    ca.close();
    cb.close();
    await server.close();
  }
});

test('an impossible move (teleport, out of the map) is dropped', async () => {
  const { server, b, ca, cb } = await twoPlayers();
  await ca.waitFor(EVENTS.WORLD_ROSTER, (m) => m.players.length === 2);
  const region = server.ctx.hub.worlds.get('krakow').region;
  const s = region.spawnAt;
  cb.send({ t: EVENTS.PLAYER_MOVE, p: [s.x, s.y, s.z], r: [0, 0], v: [0, 0, 0] });
  await pause(SETTLE_MS);
  const TELEPORT = 2000; // metres in a blink
  cb.send({ t: EVENTS.PLAYER_MOVE, p: [s.x + TELEPORT, s.y, s.z], r: [0, 0], v: [0, 0, 0] });
  await pause(SETTLE_MS);
  assert.deepEqual(server.ctx.hub.positionOf(b.player.id, 'krakow'), [s.x, s.y, s.z]);
  ca.close();
  cb.close();
  await server.close();
});

test('a walker stands on the ground (in the air it is dropped); others see the mode and the parked scooter', async () => {
  const { server, b, ca, cb } = await twoPlayers();
  try {
    await ca.waitFor(EVENTS.WORLD_ROSTER, (m) => m.players.length === 2);
    const region = server.ctx.hub.worlds.get('krakow').region;
    const at = region.spawnAt;
    const ground = region.heightAt(at.x, at.z);
    const WALK = RIDER_MODES.indexOf('walk');
    const scooter = [at.x + 2, ground, at.z, 0.5];
    cb.send({ t: EVENTS.PLAYER_MOVE, p: [at.x, ground + CONFIG.ground.standHeight, at.z], r: [0, 0], v: [0, 0, 0], m: WALK, s: scooter });
    const snap = await ca.waitFor(EVENTS.WORLD_SNAPSHOT, (m) => m.players.some((x) => x[0] === b.player.id && x[6] === WALK));
    const mine = snap.players.find((x) => x[0] === b.player.id);
    assert.deepEqual(mine.slice(7), scooter.map((v) => Math.round(v * 100) / 100), 'the parked scooter');
    const AIR = 20; // metres over the ground: nobody walks there
    cb.send({ t: EVENTS.PLAYER_MOVE, p: [at.x + 1, ground + AIR, at.z], r: [0, 0], v: [0, 0, 0], m: WALK, s: scooter });
    await pause(SETTLE_MS);
    assert.equal(server.ctx.hub.positionOf(b.player.id, 'krakow')[1], ground + CONFIG.ground.standHeight, 'walking in the air is dropped');
  } finally {
    ca.close();
    cb.close();
    await server.close();
  }
});

test('emotes: only the whitelist, one per cooldown; unknown messages and text are dropped', async () => {
  const { server, a, ca, cb } = await twoPlayers();
  await cb.waitFor(EVENTS.WORLD_ROSTER, (m) => m.players.length === 2);
  ca.send({ t: EVENTS.EMOTE_SEND, emoteId: 'WAVE' });
  const got = await cb.waitFor(EVENTS.EMOTE_RECEIVED);
  assert.deepEqual([got.playerId, got.emoteId], [a.player.id, 'WAVE']);
  ca.send({ t: EVENTS.EMOTE_SEND, emoteId: 'GG' }); // within the cooldown
  ca.send({ t: 'chat', text: 'hi, my number is 777 123 456' });
  ca.send({ t: EVENTS.EMOTE_SEND, emoteId: 'Hello there' });
  await pause(SETTLE_MS);
  assert.equal(cb.of(EVENTS.EMOTE_RECEIVED).length, 1);
  assert.ok(!cb.messages.some((m) => JSON.stringify(m).includes('777')), 'no text between players, ever');
  assert.ok(REALTIME.emoteCooldownSec > 0);
  ca.close();
  cb.close();
  await server.close();
});

test('without a token the world is closed; a bad token gets a notification', async () => {
  const server = await createTestServer({ listen: true });
  const c = await wsClient(server);
  c.send({ t: EVENTS.WORLD_JOIN, worldId: 'krakow' });
  c.send({ t: EVENTS.HELLO, token: 'forged' });
  await c.waitFor(EVENTS.NOTIFICATION);
  await pause(SETTLE_MS);
  assert.equal(server.ctx.hub.worlds.get('krakow')?.members.size ?? 0, 0);
  c.close();
  await server.close();
});

test('a wallet change reaches only its player', async () => {
  const { server, a, ca, cb } = await twoPlayers();
  await waitUntil(() => server.ctx.hub.connectionsOf(a.player.id).length);
  server.ctx.ledger.apply(a.player.id, { amount: 10, reasonCode: 'SALE', description: 'x' });
  await ca.waitFor(EVENTS.WALLET_UPDATED);
  await pause(SETTLE_MS);
  assert.equal(cb.of(EVENTS.WALLET_UPDATED).length, 0);
  ca.close();
  cb.close();
  await server.close();
});
