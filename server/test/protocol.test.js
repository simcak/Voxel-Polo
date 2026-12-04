// The server's match (MatchHost) and a page's mirror of it agree on who flies which rider, on what scooter: the setup a
// page gets, and the roster when people come and go mid-match.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MatchHost } from '../realtime/MatchHost.js';
import { Simulation } from '../../src/core/Simulation.js';
import { Mirror } from '../../src/net/Mirror.js';
import { SKIN_IDS } from '../../src/rules/kits.js';
import { STOCK } from '../../src/rules/gear.js';
import { arenaMatch } from '../../src/world/Pitch.js';
import { CONFIG } from '../../src/config.js';
import { dirFromYawPitch } from '../../src/core/math.js';
import { packRider, unpackRider } from '../../src/net/protocol.js';
import * as THREE from 'three';

const SKIN = SKIN_IDS[1];
const GEAR = { engine: 'turbo', body: 'armour', wings: 'glider' };
const YAW = 7;                   // index of the yaw in a packed rider (net/protocol.js packRider)
const TURN = 1;                  // radians the page turned its rider since the kickoff

/** A page: its own Simulation fills the context (balls, events), the mirror plays the server's match on it. */
function page() {
  const ctx = {};
  new Simulation(ctx);
  return new Mirror(ctx);
}

const view = (riders) => riders.map((r) => ({ id: r.id, human: !!r.human, skinId: r.skinId ?? null, gear: r.loadout }));

test('a page builds the line-up of the server: people on their skin and parts, bots on theirs', () => {
  const match = arenaMatch('meadow');
  const slot = { team: match.teams[0], role: 'striker', index: 0 };
  const host = new MatchHost({ ...match, humans: [{ ...slot, owner: 1, name: 'First', skinId: SKIN, gear: GEAR }] });
  const mirror = page();
  mirror.setup(host.setupMessage(), 2, () => {});
  const [server, mine] = [host.ctx.riders, mirror.ctx.riders];
  assert.deepEqual(mine.map((r) => r.id), server.map((r) => r.id), 'the same riders in the same order');
  for (const [i, r] of server.entries()) assert.deepEqual(mine[i].loadout, r.loadout, `rider ${r.id}: the same parts`);
  const first = mine.find((r) => r.name === 'First');
  assert.ok(first.human, 'a person, with a name tag');
  assert.equal(first.skinId, SKIN);
  assert.deepEqual(first.loadout, GEAR);
  assert.ok(first.perf.speed > 1, 'and the parts fly: the turbo is faster at the top');
});

test('mid-match a person takes over a bot and leaves again: the roster rebuilds just that scooter', () => {
  const match = arenaMatch('colosseum');
  const host = new MatchHost({ ...match, humans: [] });
  const mirror = page();
  mirror.setup(host.setupMessage(), 1, () => {});
  const slot = { team: match.teams[1], role: 'gunner', index: 0 };
  const taken = host.join(2, { name: 'Second', skinId: SKIN, gear: GEAR }, slot);
  assert.ok(taken);
  const before = view(mirror.ctx.riders);
  assert.deepEqual(mirror.applyRoster(host.roster()).map((r) => r.id), [taken.id], 'only their scooter changed');
  const theirs = mirror.ctx.riders.find((r) => r.id === taken.id);
  assert.deepEqual([theirs.name, theirs.human, theirs.skinId, theirs.loadout], ['Second', true, SKIN, GEAR]);
  host.leave(2);
  assert.deepEqual(mirror.applyRoster(host.roster()).map((r) => r.id), [taken.id]);
  assert.equal(theirs.human, false, 'a bot again');
  assert.equal(theirs.skinId, null, 'in the team colours');
  assert.deepEqual(view(mirror.ctx.riders).filter((r) => r.id !== taken.id), before.filter((r) => r.id !== taken.id), 'everybody else untouched');
});

test('a hello without parts flies stock', () => {
  const match = arenaMatch('meadow');
  const host = new MatchHost({ ...match, humans: [{ team: match.teams[0], role: 'warden', index: 0, owner: 1, name: 'Plain' }] });
  assert.deepEqual(host.ctx.riders.find((r) => r.owner === 1).loadout, STOCK);
});

test('a spin-out, hanging off and falling travel in the snapshot, and a person\'s rider is turned the way their page flies it', () => {
  const match = arenaMatch('meadow');
  const slot = { team: match.teams[0], role: 'striker', index: 0 };
  const host = new MatchHost({ ...match, humans: [{ ...slot, owner: 1, name: 'First' }] });
  const theirs = host.riderOf(1);
  theirs.anim.spin = CONFIG.physics.ram.spin;
  theirs.stagger = -0.5;
  theirs.tumbling = true;
  const sent = unpackRider(packRider(theirs));
  assert.equal(sent.anim.spin, CONFIG.physics.ram.spin);
  assert.equal(sent.stagger, -0.5);
  assert.equal(sent.tumbling, true);
  theirs.tumbling = false;
  const yaw = theirs.yaw + TURN;
  const state = packRider(theirs);
  state[YAW] = yaw;
  host.applyState(1, state);
  assert.ok(theirs.forward.distanceTo(dirFromYawPitch(yaw, theirs.pitch, new THREE.Vector3())) < 1e-6, 'forward follows the yaw');
});

test('the server takes the player\'s climb back into the saddle, but no faster than stagger.minTime', () => {
  const match = arenaMatch('meadow');
  const host = new MatchHost({ ...match, humans: [{ team: match.teams[0], role: 'striker', index: 0, owner: 1, name: 'First' }] });
  const theirs = host.riderOf(1);
  theirs.stagger = 1;
  theirs.staggerAge = CONFIG.missiles.stagger.minTime / 2;
  const state = packRider(theirs);
  state[state.length - 1] = 0; // the page says: back in the saddle already
  host.applyState(1, state);
  assert.ok(Math.abs(theirs.stagger - 0.5) < 1e-9, `${theirs.stagger}`);
  theirs.staggerAge = CONFIG.missiles.stagger.minTime;
  host.applyState(1, state);
  assert.equal(theirs.stagger, 0);
});
