// Riding around a city and playing in its arena share one pitch: the world and the city are never rebuilt.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { Simulation } from '../core/Simulation.js';
import { arenaMatch, pitchScale } from '../world/Pitch.js';

const cities = Object.keys(CONFIG.arenas).filter((id) => CONFIG.arenas[id].roam);

test('the city, a practice match in its arena and the city again: the same pitch object', () => {
  const sim = new Simulation({ settings: {} });
  for (const arena of cities) {
    sim.setupRoam({ arena });
    const pitch = sim.ctx.pitch;
    assert.equal(sim.phase, 'roam');
    assert.equal(sim.ctx.riders.length, 1, 'one rider of this page, no bots waiting');
    const match = arenaMatch(arena);
    sim.setup({ ...match, humans: [{ team: match.teams[0], role: 'striker', index: 0, controller: 'local', name: 'p' }] });
    assert.equal(sim.ctx.pitch, pitch, `${arena}: the match keeps the pitch`);
    assert.equal(sim.ctx.pitch.open, false, 'the match is inside the arena');
    sim.setupRoam({ arena });
    assert.equal(sim.ctx.pitch, pitch, `${arena}: back in the city on the same pitch`);
    assert.equal(sim.ctx.pitch.open, true);
  }
});

test('riding on from where the rider was (after a match), else over the main square', () => {
  const sim = new Simulation({ settings: {} });
  const at = { pos: new THREE.Vector3(12, 30, -8), yaw: 1.2, pitch: 0.1, vel: new THREE.Vector3(3, 0, 1) };
  const r = sim.setupRoam({ arena: 'krakow', at });
  assert.deepEqual([r.pos.x, r.pos.y, r.pos.z, r.yaw, r.pitch], [12, 30, -8, 1.2, 0.1]);
  assert.deepEqual([r.vel.x, r.vel.y, r.vel.z], [3, 0, 1]);
  const fresh = sim.setupRoam({ arena: 'krakow' });
  assert.ok(fresh.pos.distanceTo(sim.ctx.pitch.region.spawnAt) < 1e-6);
  assert.equal(fresh.team, CONFIG.roamer.team, 'the roamer wears no team');
});

test('the arenas of the cities play at pitch.defaultSize (the city and its auctions are built at it)', () => {
  for (const arena of cities) assert.equal(pitchScale(arenaMatch(arena).pitchSize), pitchScale(CONFIG.pitch.defaultSize), arena);
});

test('in the city: park low and slow, walk (faster running), climb back on next to the scooter', () => {
  const sim = new Simulation({ settings: {} });
  const r = sim.setupRoam({ arena: 'krakow' });
  const { pitch } = sim.ctx;
  const G = CONFIG.ground;
  assert.equal(r.park(pitch), false, 'too high over the square');
  r.pos.y = pitch.groundAt(r.pos) + G.park.maxHeight / 2;
  r.vel.set(0, 0, 0);
  assert.equal(r.park(pitch), true);
  assert.equal(r.mode, 'walk');
  const step = (seconds, run) => {
    for (let t = 0; t < seconds; t += 1 / 60) {
      Object.assign(r.intent, { throttle: 1, run });
      sim.step(1 / 60);
    }
  };
  const start = r.pos.clone();
  step(1, false);
  const walked = r.pos.distanceTo(start);
  const from = r.pos.clone();
  step(1, true);
  assert.ok(r.pos.distanceTo(from) > walked * (G.runFactor - 0.3), 'running is faster');
  assert.equal(r.mode, 'walk', 'walking past the parked scooter does not climb on');
  assert.equal(r.unpark(), false, 'too far from the scooter');
  r.pos.set(r.scooterPos.x, r.pos.y, r.scooterPos.z);
  assert.equal(r.unpark(), true);
  for (let t = 0; t < G.mountTime + 0.1; t += 1 / 60) sim.step(1 / 60);
  assert.equal(r.mode, 'fly', 'back on the scooter');
});
