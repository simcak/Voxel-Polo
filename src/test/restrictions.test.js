import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RESTRICTION_EFFECTS } from '../../shared/src/constants.js';
import { CONFIG } from '../config.js';
import { NO_LIMITS, flightLimits, skinOf } from '../rules/restrictions.js';
import { Simulation } from '../core/Simulation.js';

test('restrictions map onto the free flight', () => {
  assert.deepEqual(flightLimits([]), NO_LIMITS);
  assert.deepEqual(flightLimits(['NO_BOOST']), { noBoost: true, speed: 1 });
  assert.deepEqual(flightLimits(['SLOWED', 'NO_BOOST', 'NO_SKINS']), { noBoost: true, speed: RESTRICTION_EFFECTS.SLOWED.speedFactor });
});

test('NO_SKINS puts the team colours back', () => {
  assert.equal(skinOf('GOLD', []), CONFIG.scooter.skins.GOLD);
  assert.equal(skinOf('GOLD', ['NO_SKINS']), null);
  assert.equal(skinOf('DEFAULT', []), null);
});

/** Flies the player straight ahead over Kraków for `seconds`, boost held; returns its speed and boost. */
function fly(limits, seconds = 4) {
  const ctx = { events: { on: () => () => {}, emit() {} } };
  const sim = new Simulation(ctx);
  sim.setup({ teams: ['supernova', 'eclipse'], pitchSize: CONFIG.pitch.defaultSize, arena: 'krakow', humans: [{ team: 'supernova', role: 'striker', index: 0, controller: 'local', name: 'p' }], roam: 'city' });
  const p = ctx.player;
  p.limits = limits;
  for (let t = 0; t < seconds; t += 1 / 60) {
    Object.assign(p.intent, { throttle: 1, boost: true, yaw: 0, pitch: 0 });
    sim.step(1 / 60);
  }
  return { speed: p.vel.length(), boosting: p.boosting, boost: p.boost };
}

test('in free flight NO_BOOST and SLOWED take effect, without them the flight is as before', () => {
  const free = fly(null);
  const taxed = fly(flightLimits(['NO_BOOST', 'SLOWED']));
  assert.equal(free.boosting, true);
  assert.equal(taxed.boosting, false);
  assert.ok(taxed.speed < free.speed * RESTRICTION_EFFECTS.SLOWED.speedFactor + 1, `${taxed.speed} vs ${free.speed}`);
});
