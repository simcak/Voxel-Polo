import { CONFIG } from '../config.js';

// Who wears what: the colours of a team (the roamer of the city has its own, CONFIG.roamer) and the numbers of a role
// (the roamer has no role: its profile stands in). Pure lookups, the same in the browser and on the server.

/** The colours of a team: { color, shade, light, wardenKit? }; the roamer's kit for anything else. */
export const teamKit = (team) => CONFIG.teams[team] ?? CONFIG.roamer.kit;

/** The kit a rider wears: wardens have their own colours, like goalies in football. */
export function kitOf(team, role) {
  const kit = teamKit(team);
  return role === 'warden' ? kit.wardenKit ?? kit : kit;
}

/** The numbers of a role (CONFIG.roles); the roamer's profile for a rider without one. */
export const roleConfig = (role) => CONFIG.roles[role] ?? CONFIG.roamer.profile;

/** A role of the arena (not the roamer of the city). */
export const isMatchRole = (role) => !!CONFIG.roles[role];

/** Every skin a player can pick: DEFAULT (the team kit) and the skins of CONFIG.scooter.skins. */
export const SKIN_IDS = Object.freeze(['DEFAULT', ...Object.keys(CONFIG.scooter.skins)]);

/** The skin to paint for a skin id (null: the team kit). */
export const skinOf = (skinId) => CONFIG.scooter.skins[skinId] ?? null;
