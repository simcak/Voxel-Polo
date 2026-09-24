import { Game } from './core/Game.js';
import { applyTheme } from './ui/theme.js';

applyTheme();

try {
  // Exposed for tinkering from the browser console, e.g. skyhoop.ctx.player.boost = 1
  window.skyhoop = new Game(document.getElementById('app'));
} catch (err) {
  console.error(err);
  document.getElementById('menu').hidden = true;
  document.getElementById('error').hidden = false;
}
