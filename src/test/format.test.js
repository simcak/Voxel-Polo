import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fmt, formatNumber, formatPercent } from '../core/format.js';

test('fmt fills placeholders and leaves unknown ones empty', () => {
  assert.equal(fmt('{a} + {b} = {c}', { a: 1, b: 2 }), '1 + 2 = ');
});

test('numbers in both languages', () => {
  assert.equal(formatNumber(6000, 'en'), '6,000');
  assert.match(formatNumber(6000, 'cs'), /^6\s000$/u);
});

test('percentages follow the language', () => {
  assert.equal(formatPercent(0.21, 'en', 0), '21%');
  assert.equal(formatPercent(0.21, 'cs', 0), '21 %');
  assert.equal(formatPercent(0.098, 'cs'), '9,8 %');
});
