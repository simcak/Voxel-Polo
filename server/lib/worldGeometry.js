// @ts-check
// The open worlds as the server sees them: the same Region and city plan as the game (src/world, read only), built
// at the default pitch size like every client. Places of content are checked here, and so are flights.
import * as THREE from 'three';
import { CONFIG } from '../../src/config.js';
import { Pitch, arenaMatch, pitchScale } from '../../src/world/Pitch.js';
import { solidOffset } from '../../src/world/solids.js';
import { DISTRICT_TIERS } from '../../shared/src/constants.js';
import { SERVER_CONFIG } from '../config.js';

/** @typedef {import('../../shared/src/types.js').Vec3} Vec3 */

const M = SERVER_CONFIG.market;
const regions = new Map();
const probe = new THREE.Vector3();
const away = new THREE.Vector3();

/** Every WorldId: the arenas of src/config.js with free flight (a city). */
export const worldIds = () => Object.keys(CONFIG.arenas).filter((id) => CONFIG.arenas[id].roam);
export const isWorld = (id) => typeof id === 'string' && !!CONFIG.arenas[id]?.roam;

/** The Region of a world (built once), on the pitch of its arena's match like every page. */
export function regionOf(worldId) {
  if (!regions.has(worldId)) {
    const m = arenaMatch(worldId);
    const options = /** @type {any} */ ({ scale: pitchScale(m.pitchSize), teams: m.teams, arena: worldId }); // `arena` is untyped in Pitch's JSDoc
    regions.set(worldId, new Pitch(options).region);
  }
  return regions.get(worldId);
}

/** The houses of a city plan: auctions point into this list (buildingId = '<worldId>:<index>'). */
export const housesOf = (worldId) => regionOf(worldId).plan.houses;

/** The index of the house whose centre is within `tolerance` metres of `p` (a marker of that building), or -1. */
export function houseAt(worldId, p, tolerance) {
  return housesOf(worldId).findIndex((h) => Math.hypot(h.x - p.x, h.z - p.z) <= tolerance);
}

/** Inside the map ellipse (`tolerance`: share beyond its edge). */
export function inBounds(region, p, tolerance = 0) {
  const B = region.bounds;
  return Math.hypot((p.x - B.x) / B.a, (p.z - B.z) / B.b) <= 1 + tolerance;
}

/** Inside a building of the city or the shell of the arena. */
export function inSolid(region, p) {
  probe.set(p.x, p.y, p.z);
  return region.grid.near(p.x, p.z, 0).some((s) => solidOffset(s, probe, away) < 0) || region.shellOffset(probe, away) < 0;
}

/**
 * Why a place of content cannot be where it is, or null when it can: unknown world, outside the map, under the
 * terrain, inside a solid (checked config.market.probeHeight above the place). The centre of a house of the city plan
 * is a marker of that building (an auction), not a place inside it.
 * @param {string} worldId @param {Vec3} p
 */
export function placeProblem(worldId, p) {
  if (!isWorld(worldId)) return `unknown world ${worldId}`;
  if (![p?.x, p?.y, p?.z].every(Number.isFinite)) return 'position is not { x, y, z }';
  const region = regionOf(worldId);
  if (!inBounds(region, p)) return 'outside the map';
  if (p.y < region.heightAt(p.x, p.z) - M.groundTolerance) return 'under the terrain';
  const inside = inSolid(region, { x: p.x, y: p.y + M.probeHeight, z: p.z });
  if (inside && houseAt(worldId, p, M.houseMarkerTolerance) < 0) return 'inside a building';
  return null;
}

/** The price band of a place: the closer to the arena (0, 0), the dearer (DISTRICT_TIERS). */
export const districtTier = (p) => DISTRICT_TIERS.find((t) => Math.hypot(p.x, p.z) <= t.maxDistance)?.tier ?? 1;

