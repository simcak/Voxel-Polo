// @ts-check
// Names: the own name (shown only to the player and in a LAN room) and the generated nickname everybody else sees
// ONLINE. Plus the fictitious game card.
import { GAME_CARD, NICKNAME } from '../../../shared/src/constants.js';
import { luhnValid } from '../../../shared/src/realData.js';
import { SERVER_CONFIG } from '../../config.js';
import { realDataGuard } from '../../dialogue/realDataGuard.js';
import { normalize } from '../../lib/text.js';
import { pick } from '../../lib/random.js';

const N = SERVER_CONFIG.nicknames;
const DIGITS = 10;

/** Letters, digits, spaces and `_.-` only, at most NICKNAME.maxLength (as the LAN server always did). */
export const cleanName = (name) => String(name ?? '').replace(/[^\p{L}\p{N} _.-]/gu, '').trim().slice(0, NICKNAME.maxLength);

/** An own name that may be shown: clean, no real data, nothing from the blocklist. Null when refused. */
export function acceptableName(name) {
  const clean = cleanName(name);
  if (clean.length < NICKNAME.minLength || !realDataGuard(String(name ?? '')).ok) return null;
  const plain = normalize(clean).replace(/[^a-z0-9]/g, '');
  return N.blocklist.some((word) => plain.includes(word)) ? null : clean;
}

/** The name of a LAN room member (falls back to player.defaultLanName). */
export const lanName = (name) => acceptableName(name) ?? SERVER_CONFIG.player.defaultLanName;

/** A generated nickname of two words in `locale` (Czech words agree in gender). */
export function generateNickname(locale, rnd) {
  const groups = Object.values(N[locale] ?? N.en);
  const group = pick(rnd, groups);
  return `${pick(rnd, group.adjectives)} ${pick(rnd, group.nouns)}`;
}

/** A game card: `SKY-` and digit groups that FAIL the Luhn check, so it never passes for a real card. */
export function gameCard(rnd, holder, nowMs) {
  const length = GAME_CARD.groups * GAME_CARD.groupLength;
  let digits = '';
  for (let i = 0; i < length - 1; i++) digits += Math.floor(rnd() * DIGITS);
  let last = 0;
  while (luhnValid(digits + last) === false) last++;
  digits += (last + 1 + Math.floor(rnd() * (DIGITS - 1))) % DIGITS; // any digit but the valid one
  const groups = digits.match(new RegExp(`.{${GAME_CARD.groupLength}}`, 'g')) ?? [];
  const expires = new Date(nowMs);
  expires.setUTCFullYear(expires.getUTCFullYear() + SERVER_CONFIG.player.cardValidYears);
  const mm = String(expires.getUTCMonth() + 1).padStart(2, '0');
  const yy = String(expires.getUTCFullYear()).slice(-2);
  return { number: GAME_CARD.prefix + groups.join('-'), holder: normalize(holder).toUpperCase(), expires: `${mm}/${yy}` };
}
