// The garage: every part is something for something, the multipliers stay within their limits, and the parts really
// change how a scooter flies.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../config.js';
import { createEvents } from '../core/events.js';
import { Rider } from '../entities/Rider.js';
import { STOCK, botLoadout, normalizeLoadout, perfOf, pipsOf } from '../rules/gear.js';
import { pitchFor } from '../world/Pitch.js';

const GA = CONFIG.garage;
const STEP = 1 / 60;
const FLY_FOR = 10;              // seconds at full throttle
const NEAR_TOP = 0.9;            // share of the top speed that counts as up to speed
const HEIGHT = 20;               // metres: high over the pitch, clear of everything

test('every part: its pips add up to 0, none moves a stat by more than partPips, only known stats', () => {
  for (const slot of GA.slots) {
    for (const [id, part] of Object.entries(GA.parts[slot])) {
      const pips = Object.entries(part.pips);
      assert.equal(pips.reduce((sum, [, n]) => sum + n, 0), 0, `${slot}.${id}`);
      for (const [stat, n] of pips) {
        assert.ok(GA.stats.includes(stat), `${slot}.${id}: ${stat}`);
        assert.ok(Math.abs(n) <= GA.partPips, `${slot}.${id}: ${stat} ${n}`);
      }
      assert.ok(part.name && part.about, `${slot}.${id} has a name and a description`);
    }
  }
});

test('stock is 1 everywhere; any loadout stays within ±maxPips; unknown parts are stock', () => {
  assert.deepEqual(Object.values(perfOf(STOCK)), GA.stats.map(() => 1));
  assert.deepEqual(normalizeLoadout({ engine: 'warp-drive', body: 'armour' }), { ...STOCK, body: 'armour' });
  assert.deepEqual(normalizeLoadout(null), STOCK);
  const all = GA.slots.reduce((list, slot) => list.flatMap((l) => Object.keys(GA.parts[slot]).map((id) => ({ ...l, [slot]: id }))), [{}]);
  for (const loadout of all) for (const n of Object.values(pipsOf(loadout))) assert.ok(Math.abs(n) <= GA.maxPips, JSON.stringify(loadout));
});

test('bots: stock, the preset of their role, or random known parts, by level', () => {
  const kinds = Object.fromEntries(Object.entries(CONFIG.ai.levels).map(([id, l]) => [l.gear, id]));
  assert.deepEqual(botLoadout(kinds.stock, 'striker'), STOCK);
  assert.deepEqual(botLoadout(kinds.preset, 'warden'), normalizeLoadout(GA.presets.warden));
  const random = botLoadout(kinds.random, 'gunner', () => 0.99);
  for (const slot of GA.slots) assert.ok(GA.parts[slot][random[slot]], slot);
});

/** Flies a striker with `gear` at full throttle for FLY_FOR seconds: its speed then, and when it got near its top. */
function fly(gear) {
  const pitch = pitchFor(null, { arena: 'meadow', pitchSize: CONFIG.pitch.defaultSize });
  const r = new Rider({ id: 0, team: pitch.teams[0], role: 'striker', index: 0, number: 1, homeSide: 1, events: createEvents() });
  r.setLoadout(gear);
  r.placeAt(pitch.formation(pitch.teams[0], 'striker', 0, 1), 0);
  const top = CONFIG.flight.maxSpeed * r.perf.speed;
  let upToSpeed = null;
  for (let t = 0; t < FLY_FOR; t += STEP) {
    r.intent.throttle = 1;
    r.pos.set(0, HEIGHT, 0); // stay in the middle: only the speed counts
    r.update(STEP, pitch);
    if (upToSpeed === null && r.speed >= top * NEAR_TOP) upToSpeed = t;
  }
  return { speed: r.speed, upToSpeed };
}

test('a turbo engine flies faster at the top, a sprinter gets up to speed sooner', () => {
  const stock = fly(STOCK);
  const turbo = fly({ ...STOCK, engine: 'turbo' });
  const sprint = fly({ ...STOCK, engine: 'sprint' });
  assert.ok(turbo.speed > stock.speed, `turbo ${turbo.speed} vs stock ${stock.speed}`);
  assert.ok(sprint.speed < stock.speed, 'the sprinter tops out lower');
  assert.ok(sprint.upToSpeed < stock.upToSpeed && stock.upToSpeed < turbo.upToSpeed, JSON.stringify({ sprint, stock, turbo }));
});

test('heavier parts weigh more in collisions', () => {
  const r = new Rider({ id: 0, team: 'supernova', role: 'striker', index: 0, number: 1, homeSide: 1, events: createEvents() });
  const light = r.mass;
  r.setLoadout({ ...STOCK, body: 'armour' });
  assert.ok(r.mass > light);
});
