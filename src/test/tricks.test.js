// Tricks and turbo: a stream of tricks tires you out (tricks.fatigue), hovering tricks pay nothing, and a barrel roll
// only dodges in its first moments (tricks.list.*.dodge).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { Simulation } from '../core/Simulation.js';
import { Missile } from '../entities/Missile.js';
import { resolveContacts } from '../rules/Contacts.js';

const STEP = 1 / 60;
const SPAM_SECONDS = 10;
const T = CONFIG.tricks;

/** Bots of the meadow standing still; returns the context and a striker of each team. */
function scene() {
  const sim = new Simulation({ settings: { difficulty: 'normal' } });
  sim.setup({ teams: ['supernova', 'eclipse'], pitchSize: CONFIG.pitch.defaultSize, arena: 'meadow', humans: [] });
  const { ctx } = sim;
  const [a, b] = ctx.pitch.teams.map((t) => ctx.riders.find((r) => r.team === t && r.role === 'striker'));
  a.placeAt(new THREE.Vector3(0, 20, 0), 0);
  return { ctx, a, b };
}

/** Flies `rider` for `seconds` with `intent`, starting `trick` whenever it can; returns the boost all tricks paid. */
function fly(ctx, rider, seconds, intent, trick) {
  let paid = 0;
  const off = ctx.events.on('trick', ({ rider: r, gain }) => r === rider && (paid += gain));
  Object.assign(rider.intent, intent);
  for (let t = 0; t < seconds; t += STEP) {
    ctx.tricks.start(rider, trick);
    ctx.tricks.update(rider, STEP);
    rider.update(STEP, ctx.pitch);
  }
  off();
  return paid;
}

test('a stream of barrel rolls at speed pays far less boost than boosting burns', () => {
  const { ctx, a } = scene();
  a.speed = CONFIG.flight.maxSpeed;
  const paid = fly(ctx, a, SPAM_SECONDS, { throttle: 1 }, 'rollLeft');
  assert.ok(paid > 0, 'the first rolls still pay');
  assert.ok(paid < (CONFIG.flight.boostDrain * SPAM_SECONDS) / 2, `paid ${paid.toFixed(2)} over ${SPAM_SECONDS} s`);
});

test('a rested trick pays in full', () => {
  const { ctx, a } = scene();
  a.speed = CONFIG.flight.maxSpeed;
  a.boost = 0;
  const paid = fly(ctx, a, T.list.backflip.duration + STEP * 2, { throttle: 1 }, 'backflip');
  assert.ok(Math.abs(paid - T.list.backflip.boost) < 1e-9, `${paid}`);
});

test('a trick while hovering pays nothing', () => {
  const { ctx, a } = scene();
  a.boost = 0;
  const paid = fly(ctx, a, T.list.backflip.duration + STEP * 2, { throttle: -1 }, 'backflip');
  assert.equal(paid, 0);
});

test('a barrel roll dodges a missile only in its dodge window', () => {
  const { ctx, a, b } = scene();
  const missileAt = () => {
    const m = new Missile({ id: 1, from: a.pos, dir: new THREE.Vector3(1, 0, 0), speed: 0, shooter: b, target: a, homing: { radius: 10, grip: false } });
    ctx.missiles = [m];
    return m;
  };
  let dodged = 0;
  ctx.events.on('missile:dodged', ({ rider, by }) => rider === a && by === b && dodged++);
  assert.ok(ctx.tricks.start(a, 'rollLeft'));
  const early = missileAt();
  resolveContacts(ctx);
  resolveContacts(ctx);
  assert.equal(early.alive, true, 'flies through a fresh roll');
  assert.equal(dodged, 1, 'both sides are told once');
  for (let t = 0; t <= T.list.rollLeft.dodge; t += STEP) a.update(STEP, ctx.pitch);
  assert.ok(a.trick, 'still rolling');
  const late = missileAt();
  resolveContacts(ctx);
  assert.equal(late.alive, false, 'hits once the dodge window is over');
});
