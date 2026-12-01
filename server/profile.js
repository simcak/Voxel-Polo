// @ts-check
// Who flies on a connection, from its `hello`: a nickname others may see, a skin and parts of the garage. Anything
// unknown falls back to a default, so a page of another version still plays.
import { CONFIG } from '../src/config.js';
import { normalizeLoadout } from '../src/rules/gear.js';
import { SKIN_IDS } from '../src/rules/kits.js';
import { detectRealData } from './realData.js';
import { SERVER_CONFIG } from './config.js';

const N = CONFIG.names;

/** Letters, digits, spaces and `_.-` only, at most CONFIG.names.maxLength. */
export const cleanName = (name) => String(name ?? '').replace(/[^\p{L}\p{N} _.-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, N.maxLength);

/** Lower case without diacritics and anything but letters and digits: how the blocklist is matched. */
const plain = (text) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]/g, '');

/** A nickname that may be shown to others: clean, no real personal data, nothing from the blocklist. Null when refused. */
export function acceptableName(name) {
  const clean = cleanName(name);
  if (clean.length < N.minLength || detectRealData(String(name ?? '')).blocked) return null;
  const words = plain(clean);
  return SERVER_CONFIG.names.blocklist.some((word) => words.includes(word)) ? null : clean;
}

/** The profile of connection `id` from its hello: { name, skinId, gear }. */
export function readProfile(hello, id) {
  return {
    name: acceptableName(hello?.name) ?? `${SERVER_CONFIG.names.fallback} ${id}`,
    skinId: SKIN_IDS.includes(hello?.skinId) ? hello.skinId : SKIN_IDS[0],
    gear: normalizeLoadout(hello?.gear),
  };
}
