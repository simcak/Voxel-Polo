import { test } from 'node:test';
import assert from 'node:assert/strict';
import { amount, nextPick, rollValues, valueTexts, withAmounts } from '../../shared/src/inboxPick.js';
import { FIXTURES as F } from '../net/mock/fixtures.js';

/** A seeded random 0..1. */
const seededRandom = (seed) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

const run = (seed, count) => {
  const rnd = seededRandom(seed);
  const history = [];
  for (let i = 0; i < count; i++) history.push(nextPick(F.inbox, history, rnd, 0.5));
  return history;
};

test('a mix: scams and genuine messages half and half, every type before any twice, no variant twice too early', () => {
  const isScam = new Map(F.inbox.map((t) => [t.id, t.isScam]));
  const history = run(7, F.inbox.length * 2);
  for (let n = 1; n <= history.length; n++) {
    const scams = history.slice(0, n).filter((h) => isScam.get(h.typeId)).length;
    assert.ok(Math.abs(scams - n / 2) <= 1, `after ${n}: ${scams} scams`);
  }
  for (const side of [true, false]) {
    const types = F.inbox.filter((t) => t.isScam === side);
    const picks = history.filter((h) => isScam.get(h.typeId) === side).slice(0, types.length).map((h) => h.typeId);
    assert.equal(new Set(picks).size, picks.length, 'every type of a side once before any of them twice');
  }
  for (const t of F.inbox) {
    const variants = history.filter((h) => h.typeId === t.id).map((h) => h.variantId);
    const unique = new Set(variants.slice(0, t.variants.length));
    assert.equal(unique.size, Math.min(variants.length, t.variants.length), `${t.id}: a variant again before all were seen`);
  }
  for (let i = 1; i < history.length; i++) assert.notEqual(history[i].typeId, history[i - 1].typeId, 'never one type twice in a row');
});

test('two players, two different mixes', () => {
  assert.notDeepEqual(run(1, 10), run(2, 10));
});

test('numbers: in range and on step; amounts and texts from them', () => {
  const vars = { fee: { min: 100, max: 400, step: 50 }, no: { min: 10000, max: 99999, plain: true } };
  for (let i = 0; i < 200; i++) {
    const { fee, no } = rollValues(vars, Math.random);
    assert.ok(fee >= 100 && fee <= 400 && fee % 50 === 0, `fee ${fee}`);
    assert.ok(Number.isInteger(no) && no >= 10000 && no <= 99999, `no ${no}`);
  }
  assert.deepEqual(rollValues(vars, () => 0), { fee: 100, no: 10000 });
  assert.deepEqual(rollValues(vars, () => 0.999999), { fee: 400, no: 99999 });
  assert.equal(amount('-fee', { fee: 150 }), -150);
  assert.equal(amount(51, {}), 51);
  const o = withAmounts({ coinsDelta: '-fee', alternativePaths: [{ coinsDelta: 'fee' }] }, { fee: 150 });
  assert.deepEqual([o.coinsDelta, o.alternativePaths[0].coinsDelta], [-150, 150]);
  assert.deepEqual(valueTexts(vars, { fee: 1500, no: 48211 }, 'en'), { fee: '1,500', no: '48211' });
});
