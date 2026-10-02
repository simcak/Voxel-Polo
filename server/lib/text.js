// @ts-check
// Plain text helpers: localized content, keyword matching, placeholders.
import { DEFAULT_LOCALE } from '../../shared/src/constants.js';

/** A content text `{ cs, en }` in `locale` (falls back to the default locale); plain strings pass through. */
export function localize(text, locale) {
  if (text && typeof text === 'object' && !Array.isArray(text)) return text[locale] ?? text[DEFAULT_LOCALE] ?? '';
  return text ?? '';
}

/** Lower case without diacritics: how keywords of open questions are matched (shared/fixtures/README.md). */
export const normalize = (/** @type {string} */ text) =>
  String(text ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Fills `{name}` placeholders. */
export const fill = (/** @type {string} */ text, values = {}) =>
  text.replace(/\{(\w+)\}/g, (all, key) => (key in values ? String(values[key]) : all));
