// The graphics quality: a fixed level, or 'auto' stepping over every level by the frame rate.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../config.js';
import { Quality } from '../render/Quality.js';

const Q = CONFIG.quality;

/** Runs `seconds` of frames at `fps` through the auto quality; returns the level it ends at. */
function run(quality, fps, seconds) {
  let level = null;
  for (let t = 0; t < seconds; t += 1 / fps) level = quality.update(1 / fps, 'auto');
  return level;
}

test('a fixed level is that level', () => {
  for (const level of Q.levels) assert.equal(new Quality().update(0, level.id), level);
});

test('auto climbs to the top on a fast computer and down to the bottom on a slow one', () => {
  const q = new Quality();
  assert.equal(run(q, Q.auto.up * 2, Q.auto.sample * Q.levels.length * 2).id, Q.levels.at(-1).id);
  assert.equal(run(q, Q.auto.down / 2, Q.auto.sample * Q.levels.length * 2).id, Q.levels[0].id);
});

test('auto starts low on a chip built into the processor', () => {
  assert.equal(new Quality('ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11)').level, Q.auto.weakStart);
  assert.equal(new Quality('ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11)').level, Q.auto.start);
});

test('auto never climbs back to a level it had to leave', () => {
  const q = new Quality();
  const top = run(q, Q.auto.up * 2, Q.auto.sample * Q.levels.length * 2);
  const lower = run(q, Q.auto.down / 2, Q.auto.sample * 1.5);
  assert.notEqual(lower, top);
  assert.equal(run(q, Q.auto.up * 2, Q.auto.sample * Q.levels.length * 2), lower);
});

test('every level sets everything a level is made of; old saved details map to a level', () => {
  const keys = Object.keys(Q.levels[0]).sort();
  for (const level of Q.levels) assert.deepEqual(Object.keys(level).sort(), keys, level.id);
  for (const id of Object.values(Q.legacy)) assert.ok(Q.levels.some((l) => l.id === id), id);
});
