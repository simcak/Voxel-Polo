import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fmt, formatBreakdown, formatCountdown, formatNumber, formatPercent, formatSigned } from '../core/format.js';

test('fmt fills placeholders and leaves unknown ones empty', () => {
  assert.equal(fmt('{a} + {b} = {c}', { a: 1, b: 2 }), '1 + 2 = ');
});

test('coins in both languages, with the sign of a change', () => {
  assert.equal(formatNumber(6000, 'en'), '6,000');
  assert.match(formatNumber(6000, 'cs'), /^6\s000$/u);
  assert.equal(formatSigned(170, 'en'), '+170');
  assert.equal(formatSigned(-800, 'en'), '−800');
  assert.equal(formatSigned(0, 'en'), '0');
});

test('percentages follow the language', () => {
  assert.equal(formatPercent(0.21, 'en', 0), '21%');
  assert.equal(formatPercent(0.21, 'cs', 0), '21 %');
  assert.equal(formatPercent(0.098, 'cs'), '9,8 %');
});

test('a price breakdown shows what the server sent', () => {
  const b = formatBreakdown({ basePrice: 220, vatRate: 0.21, vatAmount: 46, fees: 10, total: 276 }, 'en');
  assert.deepEqual(b, { base: '220', vatRate: '21%', vat: '46', fees: '10', total: '276' });
});

test('countdowns', () => {
  assert.equal(formatCountdown(65_000), '1:05');
  assert.equal(formatCountdown(3_725_000), '1:02:05');
  assert.equal(formatCountdown(-5), '0:00');
});
