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

/**
 * The fastest a rider can fly over the city (m/s), from CONFIG: boost (or full throttle with NO_BOOST) for the
 * fastest role or the roamer, times roam.speed; a turbo; strafing and climbing on top. SLOWED multiplies it. The server checks moves
 * and challenge proofs by it, the mocks too.
 * @param {string} worldId @param {string[]} restrictions
 */
export function maxRoamSpeed(worldId, restrictions = []) {
  const F = CONFIG.flight;
  const roleSpeed = Math.max(...[...Object.values(CONFIG.roles), CONFIG.roamer.profile].map((r) => r.speed ?? 1));
  const roam = CONFIG.arenas[worldId]?.roam?.speed ?? 1;
  const top = restrictions.includes('NO_BOOST') ? F.maxSpeed : F.boostSpeed;
  const turbo = Math.max(...CONFIG.drift.turboSpeed, ...CONFIG.match.rocketStart.turboSpeed);
  const forward = Math.max(top * roleSpeed * roam, turbo);
  const slow = restrictions.includes('SLOWED') ? RESTRICTION_EFFECTS.SLOWED.speedFactor : 1;
  return Math.hypot(forward, F.strafeSpeed, F.climbSpeed) * slow;
}

/** NO_SKINS: the scooter shows the team colours everywhere. */
export const skinAllowed = (restrictions = []) => !restrictions.includes('NO_SKINS');

/** The skin to paint for a player's skin id and restrictions (null: the team kit). */
export const skinOf = (skinId, restrictions = []) => (skinAllowed(restrictions) ? CONFIG.scooter.skins[skinId] ?? null : null);
