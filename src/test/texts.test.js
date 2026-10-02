import { test } from 'node:test';
import assert from 'node:assert/strict';
import cs from '../texts/cs.js';
import en from '../texts/en.js';
import { applyTexts } from '../texts/apply.js';
import { CONFIG, useLocale } from '../config.js';

/** Every path to a text; arrays of strings or rows count as one leaf (their length may differ per language). */
const paths = (o, p = '') => Array.isArray(o)
  ? (o.every((x) => typeof x === 'string' || Array.isArray(x)) ? [`${p}[]`] : o.flatMap((x, i) => paths(x, `${p}[${i}]`)))
  : o && typeof o === 'object' ? Object.entries(o).flatMap(([k, v]) => paths(v, p ? `${p}.${k}` : k)) : [p];

test('cs and en have the same keys', () => {
  assert.deepEqual(new Set(paths(cs)), new Set(paths(en)));
});

test('placeholders match between the languages', () => {
  const holders = (s) => [...String(s).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');
  const walk = (a, b, p) => {
    if (typeof a === 'string') return assert.equal(holders(a), holders(b), p);
    if (Array.isArray(a) && a.every((x) => typeof x === 'string')) return;
    if (a && typeof a === 'object') for (const k of Object.keys(a)) walk(a[k], b[k], `${p}.${k}`);
  };
  walk(cs, en, 'texts');
});

test('applyTexts merges in place, so kept references see the new language', () => {
  const target = { ui: { texts: { a: 'x', keep: 1 } }, list: [{ id: 'a', n: 1 }] };
  const kept = target.ui.texts;
  applyTexts(target, { ui: { texts: { a: 'y' } }, list: [{ name: 'A' }] });
  assert.equal(kept.a, 'y');
  assert.equal(kept.keep, 1);
  assert.deepEqual(target.list[0], { id: 'a', n: 1, name: 'A' });
});

test('useLocale switches CONFIG texts and falls back to the default', () => {
  const texts = CONFIG.ui.texts;
  assert.equal(useLocale('en'), 'en');
  assert.equal(texts.playAgain, en.ui.texts.playAgain);
  assert.equal(CONFIG.roles.striker.name, en.roles.striker.name);
  assert.equal(useLocale('xx'), CONFIG.locale.default);
  assert.equal(texts.playAgain, cs.ui.texts.playAgain);
});
