import { CONFIG } from '../config.js';
import { HUMANS_PER_TEAM, MATCH_MODES } from '../../shared/src/constants.js';

// Player preferences that override CONFIG defaults at runtime.
// Stored per browser; the game works the same when storage is unavailable.
const STORAGE_KEY = 'skyhoop.settings.v1';

const defaults = () => ({
  mouseSensitivity: CONFIG.controls.mouseSensitivity,
  invertY: CONFIG.controls.invertY,
  volume: CONFIG.audio.volume,
  difficulty: CONFIG.ai.difficulty,
  team: Object.keys(CONFIG.teams)[0],
  rival: Object.keys(CONFIG.teams)[1],
  name: CONFIG.ui.defaultName,
  role: Object.keys(CONFIG.roles)[0],
  pitchSize: CONFIG.pitch.defaultSize,
  arena: CONFIG.world.defaultArena,
  daytime: CONFIG.daylight.default,
  detail: CONFIG.detail.default,
  locale: CONFIG.locale.default,
  fontScale: CONFIG.ui.fontScale.default,
  theme: CONFIG.ui.themes.default,
  welcomed: false,               // the welcome overlay was shown once
  touchpadTip: false,            // the Linux touchpad tip was shown once
  matchMode: 'SOLO',             // picked in the arena: SOLO | LAN | ONLINE
  humansPerTeam: HUMANS_PER_TEAM.min,
});

export function loadSettings() {
  const base = defaults();
  let stored;
  try {
    stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') || {};
  } catch {
    stored = {};
  }
  const s = { ...base, ...stored };
  // Guard against values that no longer exist in CONFIG.
  if (!CONFIG.teams[s.team]) s.team = base.team;
  if (!CONFIG.teams[s.rival] || s.rival === s.team) s.rival = Object.keys(CONFIG.teams).find((t) => t !== s.team);
  delete s.pixelSize; // pixel size is a config value only (graphics.pixelSize)
  if (!CONFIG.roles[s.role]) s.role = base.role;
  if (!CONFIG.ai.levels[s.difficulty]) s.difficulty = base.difficulty;
  if (!CONFIG.pitch.sizes.some((p) => p.id === s.pitchSize)) s.pitchSize = base.pitchSize;
  if (!CONFIG.arenas[s.arena]) s.arena = base.arena;
  if (!CONFIG.daylight.modes[s.daytime]) s.daytime = base.daytime;
  if (s.detail !== 'auto' && !CONFIG.detail.levels.some((l) => l.id === s.detail)) s.detail = base.detail;
  if (!CONFIG.locale.available.includes(s.locale)) s.locale = base.locale;
  if (!CONFIG.ui.fontScale.steps.includes(s.fontScale)) s.fontScale = base.fontScale;
  if (!CONFIG.ui.themes.list.includes(s.theme)) s.theme = base.theme;
  if (!MATCH_MODES.includes(s.matchMode)) s.matchMode = base.matchMode;
  if (!(s.humansPerTeam >= HUMANS_PER_TEAM.min && s.humansPerTeam <= HUMANS_PER_TEAM.max)) s.humansPerTeam = base.humansPerTeam;
  return s;
}

export function saveSettings(settings) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Storage blocked (private window, sandbox): settings last for this session only.
  }
}
