// ─────────────────────────────────────────────────────────────────────────────
//  SKYHOOP · every tunable value of the game: CONFIG, put together here from the parts in src/config/*.js
//  (match, flight, balls, ai, pitch, scenery, arenas, look, online, mock). Code always imports CONFIG from here.
//  Units: metres, seconds, degrees (converted in code). Colours: CSS hex.
//  After a change: `npm run dev` reloads by itself, or run `npm run build` again.
//  Every text the player reads lives in src/texts/cs.js and src/texts/en.js (the same tree as CONFIG):
//  they are laid over CONFIG in the player's language (src/texts/apply.js).
// ─────────────────────────────────────────────────────────────────────────────

import { DEFAULT_LOCALE, LOCALES } from '../shared/src/constants.js';
import { applyTexts } from './texts/apply.js';
import cs from './texts/cs.js';
import en from './texts/en.js';
import match from './config/match.js';
import flight from './config/flight.js';
import balls from './config/balls.js';
import ai from './config/ai.js';
import pitch from './config/pitch.js';
import scenery from './config/scenery.js';
import arenas from './config/arenas.js';
import look from './config/look.js';
import online from './config/online.js';
import mock from './config/mock.js';

/** The texts of every language. */
export const TEXTS = { cs, en };

export const CONFIG = {
  // Languages of the game (shared with the server). The player picks one at the start and in the pause menu.
  locale: { default: DEFAULT_LOCALE, available: LOCALES },
  ...match,
  ...flight,
  ...balls,
  ...ai,
  ...pitch,
  ...scenery,
  ...arenas,
  ...look,
  ...online,
  ...mock,
};

/** Lays the texts of `locale` over CONFIG (the default language when there are none). Returns the language used. */
export function useLocale(locale) {
  const id = TEXTS[locale] ? locale : CONFIG.locale.default;
  applyTexts(CONFIG, TEXTS[id]);
  CONFIG.locale.current = id;
  return id;
}

useLocale(CONFIG.locale.default);
