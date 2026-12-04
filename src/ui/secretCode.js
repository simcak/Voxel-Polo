// The secret code (CONFIG.ui.flyCode): typed on the end screen, on the SOLO page of the menu or in a paused SOLO match,
// in an arena with a city, it flies you round that city (Game.flyAround). An easter egg: nothing in the game tells of it.
import { CONFIG } from '../config.js';

const CODE = CONFIG.ui.flyCode.toLowerCase();

/** Where the code works: the end screen, the SOLO page, the pause of a SOLO match. */
function listening(game) {
  if (game.ui === 'over') return true;
  if (game.ui === 'menu') return game.menus.mode === 'solo';
  return game.ui === 'paused' && game.mode === 'solo' && !game.inNetMatch;
}

/** Watches the keys for the code (never while typing into a field). */
export function watchFlyCode(game) {
  let typed = '';
  window.addEventListener('keydown', (e) => {
    if (e.repeat || e.key.length !== 1 || e.target.closest?.('input, textarea') || !listening(game)) return;
    typed = (typed + e.key.toLowerCase()).slice(-CODE.length);
    if (typed !== CODE) return;
    typed = '';
    if (CONFIG.arenas[game.ctx.pitch.arena]?.roam) game.flyAround();
  });
}
