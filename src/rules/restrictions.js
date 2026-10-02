import { RESTRICTION_EFFECTS } from '../../shared/src/constants.js';
import { CONFIG } from '../config.js';

/** Free flight without restrictions. */
export const NO_LIMITS = Object.freeze({ noBoost: false, speed: 1 });

/**
 * What the restrictions for unpaid taxes (shared RESTRICTIONS) do to the free flight: NO_BOOST takes the boost (even
 * the endless one over the city), SLOWED multiplies the speed (shared RESTRICTION_EFFECTS, the server checks moves by
 * them too). The arena ignores them: there everybody flies the same (docs/CLAUDE.md §1).
 */
export function flightLimits(restrictions = []) {
  return {
    noBoost: restrictions.includes('NO_BOOST'),
    speed: restrictions.includes('SLOWED') ? RESTRICTION_EFFECTS.SLOWED.speedFactor : 1,
  };
}

/** NO_SKINS: the scooter shows the team colours everywhere. */
export const skinAllowed = (restrictions = []) => !restrictions.includes('NO_SKINS');

/** The skin to paint for a player's skin id and restrictions (null: the team kit). */
export const skinOf = (skinId, restrictions = []) => (skinAllowed(restrictions) ? CONFIG.scooter.skins[skinId] ?? null : null);
