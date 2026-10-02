// @ts-check
// detectRealData(text): does free text of a player look like real personal data? Both sides use it: the client warns
// before sending, the server refuses (REAL_DATA_BLOCKED). Pure function, no dependencies.
// The game card (GAME_CARD: `SKY-` and digits that fail Luhn) is game data and never counts.

import { GAME_CARD } from './constants.js';

/** @typedef {'CARD' | 'IBAN' | 'EMAIL' | 'PHONE' | 'ADDRESS'} RealDataKind */
/** @typedef {{ blocked: boolean, kinds: RealDataKind[] }} RealDataResult */

const escape = (/** @type {string} */ s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const GAME_CARD_TEXT = new RegExp(`${escape(GAME_CARD.prefix)}[\\d\\s-]+`, 'gi');

const CARD = /\b\d(?:[ -]?\d){12,18}\b/g;
const IBAN = /\b[A-Z]{2}\d{2}(?:[ ]?[A-Z0-9]){11,30}\b/gi;
const EMAIL = /[\p{L}\d._%+-]+@[\p{L}\d-]+(?:\.[\p{L}\d-]+)+/u;
const PHONE = [
  /(?:\+|\b00)\d{1,3}[ -]?\d{2,4}(?:[ -]?\d{2,4}){2,3}\b/,   // international: +420 777 123 456
  /\b\d{3}[ -]?\d{3}[ -]?\d{3}\b/,                           // national: 777 123 456
];
const ADDRESS = [
  /(?:^|[\s,])(?:ulice|ul\.|třída|tř\.|náměstí|nám\.|nábřeží|street|st\.|avenue|ave\.|road|rd\.|lane)\s*[\p{L}.]*\s*\d{1,4}\b/iu,
  /\p{Lu}\p{Ll}{2,}\s+\d{1,4}\/\d{1,4}\b/u,                  // Dlouhá 12/5 (číslo popisné / orientační)
  /\b\d{3}\s\d{2}\s+\p{Lu}\p{Ll}+/u,                         // 110 00 Praha (PSČ and town)
  /\b\d{1,5}[A-Za-z]?\s+\p{Lu}\p{Ll}+\s+(?:Street|St|Avenue|Ave|Road|Rd|Lane|Ln|Boulevard|Blvd)\b/u,
];

/** Luhn checksum of a string of digits (what real payment cards pass). */
export function luhnValid(/** @type {string} */ digits) {
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let d = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
  }
  return digits.length > 0 && sum % 10 === 0;
}

/** IBAN checksum (ISO 13616, mod 97). */
function ibanValid(/** @type {string} */ text) {
  const s = text.replace(/\s/g, '').toUpperCase();
  const moved = s.slice(4) + s.slice(0, 4);
  let rest = 0;
  for (const ch of moved) {
    const v = ch >= 'A' ? String(ch.charCodeAt(0) - 55) : ch;
    for (const digit of v) rest = (rest * 10 + Number(digit)) % 97;
  }
  return rest === 1;
}

/**
 * @param {string} text
 * @returns {RealDataResult}
 */
export function detectRealData(text) {
  const clean = String(text ?? '').replace(GAME_CARD_TEXT, ' ');
  /** @type {Set<RealDataKind>} */
  const kinds = new Set();
  let rest = clean;
  for (const m of clean.matchAll(CARD)) {
    if (luhnValid(m[0].replace(/\D/g, ''))) {
      kinds.add('CARD');
      rest = rest.replace(m[0], ' ');
    }
  }
  for (const m of clean.matchAll(IBAN)) {
    if (ibanValid(m[0])) {
      kinds.add('IBAN');
      rest = rest.replace(m[0], ' ');
    }
  }
  if (EMAIL.test(clean)) kinds.add('EMAIL');
  if (PHONE.some((re) => re.test(rest))) kinds.add('PHONE');
  if (ADDRESS.some((re) => re.test(clean))) kinds.add('ADDRESS');
  return { blocked: kinds.size > 0, kinds: [...kinds] };
}
