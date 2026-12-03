import { useLocale } from './config.js';
import { Game } from './core/Game.js';
import { loadSettings } from './core/settings.js';
import { applyTheme } from './ui/theme.js';
import { applyDomTexts } from './ui/i18n.js';

// The player's language and look first: every text and colour below is read from CONFIG.
const settings = loadSettings();
useLocale(settings.locale);
applyTheme(settings);
applyDomTexts();

try {
  // Exposed for tinkering from the browser console, e.g. voxelPolo.ctx.player.boost = 1
  window.voxelPolo = new Game(document.getElementById('app'));
} catch (err) {
  console.error(err);
  document.getElementById('menu').hidden = true;
  document.getElementById('error').hidden = false;
}
