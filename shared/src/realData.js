// @ts-check
// detectRealData(text): does free text of a player look like real personal data? Both sides use it: the client warns
// before sending, the server refuses (REAL_DATA_BLOCKED). Pure function, no dependencies. A wallet's recovery phrase
// counts too: whoever has it has the wallet.
// The game card (GAME_CARD: `SKY-` and digits that fail Luhn) is game data and never counts.

import { GAME_CARD } from './constants.js';

/** @typedef {'CARD' | 'IBAN' | 'EMAIL' | 'PHONE' | 'ADDRESS' | 'SEED_PHRASE'} RealDataKind */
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

// A recovery phrase of a crypto wallet (BIP39): 12–24 short lower-case words and nothing else, numbered or not.
const SEED_LENGTHS = [12, 15, 18, 21, 24];
const SEED_WORD = /^[a-z]{3,8}$/;
const SEED_NUMBERING = /\b\d{1,2}[.)]/g;

/** Does the whole text look like the recovery phrase of a wallet (the key to all its money)? */
function seedPhrase(/** @type {string} */ text) {
  const words = text.toLowerCase().replace(SEED_NUMBERING, ' ').split(/[\s,;]+/).filter(Boolean);
  return SEED_LENGTHS.includes(words.length) && words.every((w) => SEED_WORD.test(w));
}

const BASE58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const SOLANA_KEY_BYTES = 32;
const SOLANA_SIGNATURE_BYTES = 64;
const BYTE = 256;

/** The bytes of a base58 text (Bitcoin alphabet), or null when it is not one. */
export function base58Bytes(/** @type {string} */ text) {
  /** @type {number[]} */
  const bytes = [];
  for (const ch of text) {
    let carry = BASE58.indexOf(ch);
    if (carry < 0) return null;
    for (let i = 0; i < bytes.length; i++) {
      carry += bytes[i] * BASE58.length;
      bytes[i] = carry % BYTE;
      carry = Math.floor(carry / BYTE);
    }
    for (; carry > 0; carry = Math.floor(carry / BYTE)) bytes.push(carry % BYTE);
  }
  for (const ch of text) {
    if (ch !== BASE58[0]) break;
    bytes.push(0);
  }
  return bytes.reverse();
}

/** A public address on Solana (a base58 public key of 32 bytes): where a parent's wallet gets copies of badges. */
export function isSolanaAddress(/** @type {unknown} */ text) {
  return typeof text === 'string' && text.length > 0 && base58Bytes(text)?.length === SOLANA_KEY_BYTES;
}

/** The id of a Solana transaction (its first signature: base58 of 64 bytes). People paste it where an address belongs. */
export function isSolanaSignature(/** @type {unknown} */ text) {
  return typeof text === 'string' && text.length > 0 && base58Bytes(text)?.length === SOLANA_SIGNATURE_BYTES;
}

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
  if (seedPhrase(clean)) kinds.add('SEED_PHRASE');
  return { blocked: kinds.size > 0, kinds: [...kinds] };
}
