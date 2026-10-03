// Missile hits and rams (A1): a hit without the Comet still slows you down, a ram from behind knocks it loose.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { Simulation } from '../core/Simulation.js';
import { missileHit } from '../control/actions.js';
import { resolveCollisions } from '../rules/Collisions.js';

const CRUISE = 20;               // m/s of the rider being chased
const GAP = 1.5;                 // metres between the two (inside the collision distance)

/** Bots of the meadow standing still; returns the context and a striker of each team. */
function scene() {
  const sim = new Simulation({ settings: { difficulty: 'normal' } });
  sim.setup({ teams: ['supernova', 'eclipse'], pitchSize: CONFIG.pitch.defaultSize, arena: 'meadow', humans: [] });
  const { ctx } = sim;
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
