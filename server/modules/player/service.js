// @ts-check
// Guest players: sign-up with an own name (checked) and a generated nickname, the game card and the start.
import { SERVER_CONFIG } from '../../config.js';
import { AppError } from '../../plugins/errors.js';
import { realDataGuard } from '../../dialogue/realDataGuard.js';
import { newId } from '../../lib/ids.js';
import { acceptableName, gameCard, generateNickname } from './names.js';

const P = SERVER_CONFIG.player;

export function createPlayerService(ctx, rnd = Math.random) {
  const { db, players, clock } = ctx;

  return {
    /** POST /auth/guest: the new player (the token is signed by the route). */
    create({ nickname, locale }) {
      if (!realDataGuard(nickname).ok) throw new AppError('REAL_DATA_BLOCKED');
      const own = acceptableName(nickname);
      if (!own) throw new AppError('VALIDATION', 'nickname refused');
      const publicNickname = generateNickname(locale, rnd);
      const card = gameCard(rnd, publicNickname, clock.now());
      const id = newId('player');
      db.transaction(() => {
        players.insert({
          id, nickname: own, public_nickname: publicNickname, locale, level: P.startingLevel, skin_id: 'DEFAULT',
          card_number: card.number, card_holder: card.holder, card_expires: card.expires, created_at: clock.iso(),
        });
        ctx.onPlayerCreated?.forEach((fn) => fn(id));
      })();
      return players.get(id);
    },

    setLocale(player, locale) {
      players.setLocale(player.id, locale);
      return players.get(player.id);
    },
  };
}
