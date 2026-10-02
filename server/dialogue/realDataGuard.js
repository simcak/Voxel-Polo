// @ts-check
// Every free text of a player passes here: it wraps detectRealData of the shared contract (the same check the game
// runs before sending). The game card (`SKY-…`, failing Luhn) is game data and passes.
import { detectRealData } from '../../shared/src/realData.js';
import { AppError } from '../plugins/errors.js';

/** @returns {{ ok: true } | { ok: false, code: 'REAL_DATA_BLOCKED', kinds: string[] }} */
export function realDataGuard(text) {
  const result = detectRealData(text);
  return result.blocked ? { ok: false, code: 'REAL_DATA_BLOCKED', kinds: result.kinds } : { ok: true };
}

/** Throws REAL_DATA_BLOCKED (its message explains why) when `text` looks like real personal data. */
export function assertNoRealData(text) {
  if (!realDataGuard(text).ok) throw new AppError('REAL_DATA_BLOCKED');
}
