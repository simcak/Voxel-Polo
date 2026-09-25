import { CONFIG } from '../config.js';

// Player preferences that override CONFIG defaults at runtime.
// Stored per browser; the game works the same when storage is unavailable.
const STORAGE_KEY = 'skyhoop.settings.v1';

const defaults = () => ({
  mouseSensitivity: CONFIG.controls.mouseSensitivity,
  invertY: CONFIG.controls.invertY,
  pixelSize: CONFIG.graphics.pixelSize,
  volume: CONFIG.audio.volume,
  difficulty: CONFIG.ai.difficulty,
  team: Object.keys(CONFIG.teams)[0],
  role: Object.keys(CONFIG.roles)[0],
  pitchSize: CONFIG.pitch.defaultSize,
});

export function loadSettings() {
  const base = defaults();
  let stored = {};
  try {
    stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') || {};
  } catch {
    stored = {};
  }
  const s = { ...base, ...stored };
  // Guard against values that no longer exist in CONFIG.
  if (!CONFIG.teams[s.team]) s.team = base.team;
  if (!CONFIG.roles[s.role]) s.role = base.role;
  if (!CONFIG.ai.levels[s.difficulty]) s.difficulty = base.difficulty;
  if (!CONFIG.pitch.sizes.some((p) => p.id === s.pitchSize)) s.pitchSize = base.pitchSize;
  return s;
}

export function saveSettings(settings) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Storage blocked (private window, sandbox): settings last for this session only.
  }
}
