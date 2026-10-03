import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SnapshotBuffer } from '../net/interp.js';

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≈ ${b}`);

test('a player is blended between the two snapshots around the delayed time', () => {
  const buf = new SnapshotBuffer({ delay: 0.1, keep: 8 });
  buf.push(1.0, [['a', 0, 10, 0, 0, 0]]);
  buf.push(1.1, [['a', 10, 10, 0, 0, 0]]);
  near(buf.sample(1.15).get('a').x, 5);
  near(buf.sample(1.1).get('a').x, 0);
});

test('past the newest snapshot it holds still', () => {
  const buf = new SnapshotBuffer({ delay: 0.1, keep: 8 });
  buf.push(1.0, [['a', 0, 0, 0, 0, 0]]);
  buf.push(1.1, [['a', 4, 0, 0, 0, 0]]);
  near(buf.sample(9).get('a').x, 4);
});

test('the yaw turns the short way round', () => {
  const buf = new SnapshotBuffer({ delay: 0, keep: 8 });
  buf.push(0, [['a', 0, 0, 0, Math.PI - 0.1, 0]]);
  buf.push(1, [['a', 0, 0, 0, -Math.PI + 0.1, 0]]);
  const yaw = buf.sample(0.5).get('a').yaw;
  near(Math.cos(yaw), -1);
});

test('who left is gone, who came stands where he came', () => {
  const buf = new SnapshotBuffer({ delay: 0, keep: 8 });
  buf.push(0, [['a', 0, 0, 0, 0, 0], ['b', 1, 1, 1, 0, 0]]);
  buf.push(1, [['a', 2, 0, 0, 0, 0], ['c', 7, 7, 7, 0, 0]]);
  const s = buf.sample(0.5);
  assert.equal(s.has('b'), false);
  near(s.get('c').x, 7);
});

test('only `keep` snapshots stay', () => {
  const buf = new SnapshotBuffer({ delay: 0, keep: 3 });
  for (let i = 0; i < 10; i++) buf.push(i, []);
  assert.equal(buf.snaps.length, 3);
});

test('what a player does and where the scooter stands come from the newer snapshot', () => {
  const buf = new SnapshotBuffer({ delay: 0, keep: 8 });
  buf.push(0, [['a', 0, 50, 0, 0, 0, 0]]);
  buf.push(1, [['a', 2, 1, 0, 0, 0, 2, 5, 0, 6, 1.5]]);
  const s = buf.sample(0.5).get('a');
  assert.equal(s.mode, 'walk');
  assert.deepEqual(s.scooter, [5, 0, 6, 1.5]);
  buf.push(2, [['a', 2, 9, 0, 0, 0, 0]]);
  const flying = buf.sample(2).get('a');
  assert.equal(flying.mode, 'fly');
  assert.equal(flying.scooter, null);
});
