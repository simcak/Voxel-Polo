// Missile hits and rams: a hit without the Comet still slows you down, a ram from behind knocks it loose and spins
// the victim out, light bumps never cost the Comet. A missile throws the rider half off the scooter (he climbs back,
// a warden sooner); a second one, or a strong one at the Comet carrier, throws him to the ground with it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { Simulation } from '../core/Simulation.js';
import { missileHit } from '../control/actions.js';
import { resolveCollisions } from '../rules/Collisions.js';
import { STOCK } from '../rules/gear.js';

const CRUISE = 20;               // m/s of the rider being chased
const GAP = 1.5;                 // metres between the two (inside the collision distance)

/** Bots of the meadow standing still on stock scooters; returns the context and a striker of each team. */
function scene() {
  const sim = new Simulation({ settings: { difficulty: 'normal' } });
  sim.setup({ teams: ['supernova', 'eclipse'], pitchSize: CONFIG.pitch.defaultSize, arena: 'meadow', humans: [] });
  const { ctx } = sim;
  for (const r of ctx.riders) r.setLoadout(STOCK);
  const [a, b] = ctx.pitch.teams.map((t) => ctx.riders.find((r) => r.team === t && r.role === 'striker'));
  return { ctx, a, b };
}

/** Both fly east; `chaser` sits right behind `carrier`, a bit faster. */
function chase(chaser, carrier) {
  carrier.placeAt(new THREE.Vector3(0, 20, 0), Math.PI / 2);
  chaser.placeAt(new THREE.Vector3(-GAP, 20, 0), Math.PI / 2);
  carrier.vel.set(CRUISE, 0, 0);
  carrier.speed = CRUISE;
}

test('a ram from behind knocks the Comet loose once it is no longer secure', () => {
  const { ctx, a, b } = scene();
  chase(a, b);
  ctx.comet.attach(b);
  ctx.comet.heldFor = CONFIG.rules.possession.secure;
  assert.ok(a.startShove(new THREE.Vector3(1, 0, 0), b));
  a.vel.set(CONFIG.shove.speed, 0, 0);
  resolveCollisions(ctx);
  assert.equal(b.hasComet, false, 'the carrier lost the Comet');
  assert.equal(b.anim.spin, CONFIG.physics.ram.spin, 'spun out');
  assert.equal(b.controllable, false);
});

test('a ram right after a catch is only a hard bump: the Comet stays, no spin-out', () => {
  const { ctx, a, b } = scene();
  chase(a, b);
  ctx.comet.attach(b);
  assert.ok(a.startShove(new THREE.Vector3(1, 0, 0), b));
  a.vel.set(CONFIG.shove.speed, 0, 0);
  resolveCollisions(ctx);
  assert.equal(b.hasComet, true);
  assert.equal(b.anim.spin, 0);
});

test('a side bump softer than physics.knockDv keeps the Comet in the hands', () => {
  const { ctx, a, b } = scene();
  chase(a, b);
  ctx.comet.attach(b);
  ctx.comet.heldFor = CONFIG.rules.possession.secure;
  a.placeAt(new THREE.Vector3(0, 20, GAP), 0);
  const restitution = 1 + CONFIG.physics.restitution;
  const felt = CONFIG.physics.knockDv * 0.8; // a crash that knocked the Comet loose before v10
  a.vel.set(0, 0, (-felt * 2) / restitution); // equal masses: each feels half the impulse
  let strength = 0;
  ctx.events.on('bump', (e) => (strength = e.strength));
  resolveCollisions(ctx);
  assert.ok(Math.abs(strength - felt) < 1e-6, `felt ${strength}`);
  assert.equal(b.hasComet, true);
  assert.equal(b.anim.spin, 0);
});

test('a plain bump from behind does not knock the Comet loose', () => {
  const { ctx, a, b } = scene();
  chase(a, b);
  ctx.comet.attach(b);
  ctx.comet.heldFor = CONFIG.rules.possession.secure;
  a.vel.set(CONFIG.shove.speed, 0, 0);
  resolveCollisions(ctx);
  assert.equal(b.hasComet, true);
});

test('a ram at a rival flying away lasts until it can reach him', () => {
  const { a, b } = scene();
  chase(a, b);
  b.pos.x += CONFIG.shove.range - GAP;
  a.startShove(new THREE.Vector3(1, 0, 0), b);
  assert.ok(a.shoveTime > CONFIG.shove.time && a.shoveTime <= CONFIG.shove.maxTime, `${a.shoveTime}`);
});

test('a missile from behind slows a rider without the Comet at once and never pushes him on', () => {
  const { ctx, a, b } = scene();
  chase(a, b);
  const missile = { pos: a.pos.clone(), shooter: a };
  missileHit(ctx, b, missile);
  assert.ok(b.speed < CRUISE * CONFIG.missiles.hit.brake + 1e-6, `${b.speed}`);
  assert.ok(b.vel.dot(b.forward) < CRUISE, 'no push forwards');
  assert.ok(b.slowFactor < 1);
});

const ST = CONFIG.missiles.stagger;
const KO = CONFIG.missiles.knock;

/** Steps the physics of the riders `seconds` on (the riders under test hang or fall: nobody steers them). */
function run(ctx, seconds) {
  for (let t = 0; t < seconds; t += 1 / 60) for (const r of ctx.riders) r.update(1 / 60, ctx.pitch);
}

test('a missile hit throws the rider half off the scooter: the Comet flies out and he cannot catch it back', () => {
  const { ctx, a, b } = scene();
  chase(a, b);
  ctx.comet.attach(b);
  missileHit(ctx, b, { pos: a.pos.clone(), shooter: a, power: 0 });
  assert.equal(b.hasComet, false);
  assert.equal(Math.abs(b.stagger), 1, 'hanging off');
  assert.equal(b.ready, true, 'a second missile can still hit him');
  assert.equal(b.controllable, false, 'no control while hanging off');
  ctx.comet.blockTimer = 0;
  ctx.comet.pos.copy(b.pos);
  assert.equal(ctx.comet.canBeCaughtBy(b), false, 'no catch while hanging off');
});

test('he climbs back into the saddle on his own in stagger.time, a warden in his share of it, sooner by climbing', () => {
  const { ctx, a, b } = scene();
  const warden = ctx.riders.find((r) => r.team === b.team && r.role === 'warden');
  for (const r of [b, warden]) missileHit(ctx, r, { pos: a.pos.clone(), shooter: a, power: 0 });
  b.unstagger(ST.time * 0.5);
  warden.unstagger(ST.time * 0.5);
  assert.ok(Math.abs(b.stagger - Math.sign(b.stagger) * 0.5) < 1e-9, `${b.stagger}`);
  assert.equal(warden.stagger, 0, 'a warden is back sooner');
  b.climb(0.5);
  assert.equal(b.stagger, 0);
  assert.equal(b.controllable, true);
});

test('a second missile while he hangs off throws him to the ground with the scooter right beside him', () => {
  const { ctx, a, b } = scene();
  chase(a, b);
  missileHit(ctx, b, { pos: a.pos.clone(), shooter: a, power: 0 });
  let outcome = null;
  ctx.events.on('missile:hit', (e) => (outcome = e.outcome));
  missileHit(ctx, b, { pos: a.pos.clone(), shooter: a, power: 0 });
  assert.equal(outcome, 'down');
  assert.equal(b.tumbling, true);
  assert.equal(b.ready, false, 'falling: no more hits, no catch');
  for (let t = 0; b.tumbling && t < 6; t += 1 / 60) run(ctx, 1 / 60);
  assert.equal(b.tumbling, false);
  assert.equal(b.mode, 'down', 'on the ground');
  const apart = Math.hypot(b.scooterPos.x - b.pos.x, b.scooterPos.z - b.pos.z);
  assert.ok(apart <= KO.slide[1] + 1e-6, `the scooter lies ${apart} m away`);
});

test('a strong missile throws the Comet carrier off at once; a weak one only half', () => {
  for (const [power, outcome] of [[KO.strongPower, 'down'], [KO.strongPower / 2, 'stagger']]) {
    const { ctx, a, b } = scene();
    chase(a, b);
    ctx.comet.attach(b);
    let seen = null;
    ctx.events.on('missile:hit', (e) => (seen = e.outcome));
    missileHit(ctx, b, { pos: a.pos.clone(), shooter: a, power });
    assert.equal(seen, outcome, `power ${power}`);
  }
});

test('a hit on a gunner typing at a beacon tells the shooter he stopped the loading', () => {
  const { ctx, a } = scene();
  const gunner = ctx.riders.find((r) => r.team !== a.team && r.role === 'gunner');
  const beacon = ctx.beacons[0];
  beacon.state = 'free';
  gunner.placeAt(beacon.pos, 0);
  beacon.claim(gunner);
  gunner.claiming = beacon;
  let told = null;
  ctx.events.on('rider:spin', (e) => (told = e.wasLoading));
  missileHit(ctx, gunner, { pos: a.pos.clone(), shooter: a, power: 0 });
  assert.equal(told, true);
  assert.equal(gunner.claiming, null, 'the beacon is lost');
});
