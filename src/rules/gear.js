import { CONFIG } from '../config.js';

// The parts of the scooter (CONFIG.garage) and what they do to a rider: the same numbers in the browser, on the
// server and for bots. Pure lookups.

const GA = CONFIG.garage;

/** The stock part of every slot (the first one). */
export const STOCK = Object.freeze(Object.fromEntries(GA.slots.map((slot) => [slot, Object.keys(GA.parts[slot])[0]])));

/** A loadout { slot: part id } with a known part in every slot (stock for anything else). */
export function normalizeLoadout(gear) {
  return Object.fromEntries(GA.slots.map((slot) => [slot, GA.parts[slot][gear?.[slot]] ? gear[slot] : STOCK[slot]]));
}

/** The pips of every stat over a loadout, each within ±maxPips. */
export function pipsOf(loadout) {
  const pips = Object.fromEntries(GA.stats.map((stat) => [stat, 0]));
  for (const slot of GA.slots) for (const [stat, n] of Object.entries(GA.parts[slot][loadout[slot]]?.pips ?? {})) pips[stat] += n;
  for (const stat of GA.stats) pips[stat] = Math.max(-GA.maxPips, Math.min(GA.maxPips, pips[stat]));
  return pips;
}

/** The multipliers of a loadout: { speed, accel, handling, boost, weight }, all 1 in stock parts. */
export function perfOf(loadout) {
  const pips = pipsOf(loadout);
  return Object.fromEntries(GA.stats.map((stat) => [stat, 1 + pips[stat] * GA.perPip[stat]]));
}

/** A bot's parts: by its level (ai.levels.*.gear) stock, the preset of its role, or a random part per slot. */
export function botLoadout(difficulty, role, random = Math.random) {
  const kind = CONFIG.ai.levels[difficulty]?.gear ?? 'stock';
  if (kind === 'preset') return normalizeLoadout(GA.presets[role]);
  if (kind !== 'random') return { ...STOCK };
  return Object.fromEntries(GA.slots.map((slot) => {
    const ids = Object.keys(GA.parts[slot]);
    return [slot, ids[Math.floor(random() * ids.length)]];
  }));
}
