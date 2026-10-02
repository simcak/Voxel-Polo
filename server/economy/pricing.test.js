import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TAX_RATES } from '../../shared/src/constants.js';
import { priceBreakdown, priceOfQty, roundCoins, taxIncome } from './pricing.js';

test('rounding is half up to whole coins, also for floats like 0.21 × 50', () => {
  assert.equal(roundCoins(10.5), 11);
  assert.equal(roundCoins(10.49), 10);
  assert.equal(roundCoins(0.21 * 50), 11);
  assert.equal(roundCoins(-4.5), -5);
  assert.equal(roundCoins(0), 0);
});

test('price breakdown: base + VAT + fees = total', () => {
  const p = priceBreakdown(220, 'VAT', 10);
  assert.deepEqual(p, { basePrice: 220, vatRate: TAX_RATES.VAT, vatAmount: 46, fees: 10, total: 276 });
  assert.equal(priceBreakdown(100, 'VAT_REDUCED').vatAmount, 12);
  assert.deepEqual(priceOfQty(p, 2), { basePrice: 440, vatRate: TAX_RATES.VAT, vatAmount: 92, fees: 20, total: 552 });
});

test('income tax: gross, tax, net (the numbers of the Bob scenario)', () => {
  assert.deepEqual(taxIncome(200), { gross: 200, tax: 30, net: 170 });
  assert.deepEqual(taxIncome(120), { gross: 120, tax: 18, net: 102 });
  assert.deepEqual(taxIncome(0), { gross: 0, tax: 0, net: 0 });
});
