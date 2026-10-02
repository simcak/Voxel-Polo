import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ringPassed } from '../world/ringMath.js';

const ring = { position: { x: 0, y: 30, z: 0 }, radius: 9, yaw: 0 }; // fly through along +z

test('through the middle, forwards', () => {
  assert.equal(ringPassed({ x: 0, y: 30, z: -1 }, { x: 0, y: 30, z: 1 }, ring), true);
});

test('backwards does not count', () => {
  assert.equal(ringPassed({ x: 0, y: 30, z: 1 }, { x: 0, y: 30, z: -1 }, ring), false);
});

test('beside the ring does not count', () => {
  assert.equal(ringPassed({ x: 10, y: 30, z: -1 }, { x: 10, y: 30, z: 1 }, ring), false);
  assert.equal(ringPassed({ x: 0, y: 40, z: -1 }, { x: 0, y: 40, z: 1 }, ring), false);
});

test('the crossing point is checked, not the ends', () => {
  // A long, diagonal step whose ends are far from the ring but crosses its middle.
  assert.equal(ringPassed({ x: -20, y: 30, z: -10 }, { x: 20, y: 30, z: 10 }, ring), true);
});

test('a turned ring', () => {
  const east = { ...ring, yaw: Math.PI / 2 }; // fly through along +x
  assert.equal(ringPassed({ x: -1, y: 30, z: 0 }, { x: 1, y: 30, z: 0 }, east), true);
  assert.equal(ringPassed({ x: 0, y: 30, z: -1 }, { x: 0, y: 30, z: 1 }, east), false);
});
