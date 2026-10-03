import { CONFIG } from '../config.js';

// Player preferences that override CONFIG defaults at runtime.
// Stored per browser; the game works the same when storage is unavailable. Only the keys below are kept: what older
// versions stored (team, rival, role, pitch, bots, match mode…) is dropped when it is read.
const STORAGE_KEY = 'skyhoop.settings.v1';

const defaults = () => ({
  mouseSensitivity: CONFIG.controls.mouseSensitivity,
  invertY: CONFIG.controls.invertY,
  volume: CONFIG.audio.volume,
  name: CONFIG.ui.defaultName,   // the nickname of the login form
  arena: CONFIG.world.defaultArena, // the city
  daytime: CONFIG.daylight.default, // riding the city alone (the shared world has the server's sky)
  quality: CONFIG.quality.default,
  locale: CONFIG.locale.default,
  fontScale: CONFIG.ui.fontScale.default,
  theme: CONFIG.ui.themes.default,
  welcomed: false,               // the welcome overlay was shown once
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
  if (!CONFIG.arenas[s.arena]?.roam) s.arena = base.arena;
  if (!CONFIG.daylight.modes[s.daytime]) s.daytime = base.daytime;
  if (s.quality !== 'auto' && !CONFIG.quality.levels.some((l) => l.id === s.quality)) s.quality = base.quality;
  if (!CONFIG.locale.available.includes(s.locale)) s.locale = base.locale;
  if (!CONFIG.ui.fontScale.steps.includes(s.fontScale)) s.fontScale = base.fontScale;
  if (!CONFIG.ui.themes.list.includes(s.theme)) s.theme = base.theme;
  return s;
}

export function saveSettings(settings) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Storage blocked (private window, sandbox): settings last for this session only.
  }
}
