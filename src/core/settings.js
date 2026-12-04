import { CONFIG, TEXTS } from '../config.js';
import { TEAM_IDS } from '../world/Pitch.js';
import { SKIN_IDS } from '../rules/kits.js';
import { STOCK, normalizeLoadout } from '../rules/gear.js';

// Player preferences that override CONFIG defaults at runtime.
// Stored per browser; the game works the same when storage is unavailable. Only the keys below are kept: what older
// versions stored (the open world's welcome, the match mode…) is dropped when it is read.
const STORAGE_KEY = 'voxel-polo.settings.v1';

const defaults = () => ({
  mouseSensitivity: CONFIG.controls.mouseSensitivity,
  invertY: CONFIG.controls.invertY,
  volume: CONFIG.audio.volume,
  name: CONFIG.ui.defaultName,   // the nickname the others see in LAN and ONLINE
  skinId: SKIN_IDS[0],           // the garage: the skin and the parts of your scooter
  gear: { ...STOCK },
  team: TEAM_IDS[0],             // the SOLO match: your team, the rival, your role, the bots, the arena, the pitch
  rival: TEAM_IDS[1],
  role: Object.keys(CONFIG.roles)[0],
  difficulty: CONFIG.ai.difficulty,
  arena: CONFIG.world.defaultArena,
  pitchSize: CONFIG.pitch.defaultSize,
  daytime: CONFIG.daylight.default, // a match of the server has its own sky
  quality: CONFIG.quality.default,
  locale: CONFIG.locale.default,
  fontScale: CONFIG.ui.fontScale.default,
  theme: CONFIG.ui.themes.default,
  touchpadTip: false,            // the Linux touchpad tip was shown once
});

export function loadSettings() {
  const base = defaults();
  let stored;
  try {
    stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') || {};
  } catch {
    stored = {};
  }
  const s = Object.fromEntries(Object.entries(base).map(([k, v]) => [k, k in stored && typeof stored[k] === typeof v ? stored[k] : v]));
  if (!('quality' in stored) && stored.detail) s.quality = stored.detail === 'auto' ? 'auto' : CONFIG.quality.legacy[stored.detail] ?? base.quality;
  // Guard against values that no longer exist in CONFIG.
  if (!SKIN_IDS.includes(s.skinId)) s.skinId = base.skinId;
  s.gear = normalizeLoadout(s.gear);
  if (!CONFIG.teams[s.team]) s.team = base.team;
  if (!CONFIG.teams[s.rival] || s.rival === s.team) s.rival = TEAM_IDS.find((t) => t !== s.team);
  if (!CONFIG.roles[s.role]) s.role = base.role;
  if (!CONFIG.ai.levels[s.difficulty]) s.difficulty = base.difficulty;
  if (!CONFIG.arenas[s.arena]) s.arena = base.arena;
  if (!CONFIG.pitch.sizes.some((p) => p.id === s.pitchSize)) s.pitchSize = base.pitchSize;
  if (!CONFIG.daylight.modes[s.daytime]) s.daytime = base.daytime;
  if (s.quality !== 'auto' && !CONFIG.quality.levels.some((l) => l.id === s.quality)) s.quality = base.quality;
  if (!CONFIG.locale.available.includes(s.locale)) s.locale = base.locale;
  if (!CONFIG.ui.fontScale.steps.includes(s.fontScale)) s.fontScale = base.fontScale;
  if (!CONFIG.ui.themes.list.includes(s.theme)) s.theme = base.theme;
  localizeName(s);
  return s;
}

/** A nickname nobody picked (the default of some language) follows the language of the page. */
export function localizeName(settings) {
  if (Object.values(TEXTS).some((t) => t.ui.defaultName === settings.name)) settings.name = CONFIG.ui.defaultName;
}

export function saveSettings(settings) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Storage blocked (private window, sandbox): settings last for this session only.
  }
}
