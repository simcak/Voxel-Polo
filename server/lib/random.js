// @ts-check
// Seeded randomness (mulberry32), so picks that must be the same everywhere (auctioned houses, revenue of a
// business day) depend only on their seed.

/** A random function [0, 1) for a numeric or string seed. */
export function seeded(seed) {
  let a = typeof seed === 'number' ? seed >>> 0 : hash(String(seed));
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** FNV-1a. */
export function hash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

export const pick = (rnd, list) => list[Math.floor(rnd() * list.length)];
export const between = (rnd, min, max) => min + rnd() * (max - min);
