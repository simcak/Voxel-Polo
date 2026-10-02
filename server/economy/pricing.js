// @ts-check
// Prices and taxes. Only the server rounds (docs/CLAUDE.md §6.0): coins are whole, every tax and fee is rounded half
// up to config.pricing.coinStep. Rates come from the shared TAX_RATES.
import { TAX_RATES } from '../../shared/src/constants.js';
import { SERVER_CONFIG } from '../config.js';

/** @typedef {import('../../shared/src/types.js').PriceBreakdown} PriceBreakdown */

const STEP = SERVER_CONFIG.pricing.coinStep;
const FLOAT_EPSILON = 1e-9;          // 0.21 × 50 must round like 10.5, not 10.499999…
const PERCENT = 100;

/** Rounds coins half up (away from zero for negative amounts). */
export function roundCoins(value) {
  const steps = Math.floor(Math.abs(value) / STEP + 0.5 + FLOAT_EPSILON);
  return Math.sign(value) * steps * STEP || 0;
}

/**
 * Price of a purchase: base + VAT + fees = total.
 * @param {number} basePrice whole coins
 * @param {keyof typeof TAX_RATES} vatKind VAT or VAT_REDUCED
 * @param {number} [fees]
 * @returns {PriceBreakdown}
 */
export function priceBreakdown(basePrice, vatKind = 'VAT', fees = 0) {
  const vatRate = TAX_RATES[vatKind];
  const vatAmount = roundCoins(basePrice * vatRate);
  return { basePrice, vatRate, vatAmount, fees, total: basePrice + vatAmount + fees };
}

/** The breakdown of `qty` pieces of one offer (every part times qty). */
export function priceOfQty(breakdown, qty) {
  return {
    basePrice: breakdown.basePrice * qty,
    vatRate: breakdown.vatRate,
    vatAmount: breakdown.vatAmount * qty,
    fees: breakdown.fees * qty,
    total: breakdown.total * qty,
  };
}

/** Income tax of a gross income: what is withheld and what is left. */
export function taxIncome(gross) {
  const tax = roundCoins(gross * TAX_RATES.INCOME);
  return { gross, tax, net: gross - tax };
}

/** A rate as whole percent for texts (0.21 → 21). */
export const percent = (rate) => Math.round(rate * PERCENT * PERCENT) / PERCENT;
