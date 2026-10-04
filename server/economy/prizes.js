// @ts-check
// Prizes of the matches of the arenas (the server referees them, so the result counts; practice runs only in the
// browser). Taxed income through the ledger (MATCH_PRIZE: gross, tax, net), once per match and player, then
// match:prize and a notification.
import { EVENTS } from '../../shared/src/events.js';
import { SERVER_CONFIG } from '../config.js';
import { fill, localize } from '../lib/text.js';

const P = SERVER_CONFIG.arena.prize;
const PENDING = '';

export function createPrizes(ctx) {
  const { db, players, texts } = ctx;
  const claim = db.prepare('INSERT OR IGNORE INTO match_prizes (match_id, player_id, transaction_id) VALUES (?, ?, ?)');
  const done = db.prepare('UPDATE match_prizes SET transaction_id = ? WHERE match_id = ? AND player_id = ?');

  /** @param {{ results(): any[] | null }} host @param {Map<number, any>} owners connection id → connection */
  return function payPrizes(host, owners, matchId) {
    for (const r of host.results() ?? []) {
      const playerId = owners.get(r.owner)?.playerId;
      if (!playerId || !players.get(playerId)) continue;
      const gross = (r.won ? P.win : r.draw ? P.draw : P.loss) + P.perGoal * r.goals;
      db.transaction(() => {
        if (!claim.run(matchId, playerId, PENDING).changes) return;
        const { locale } = players.get(playerId);
        const { transaction, tax, net } = ctx.payIncome(playerId, { gross, reasonCode: 'MATCH_PRIZE', description: ctx.describe('MATCH_PRIZE', locale) });
        done.run(transaction.id, matchId, playerId);
        ctx.notify(playerId, EVENTS.MATCH_PRIZE, { matchId, transaction });
        if (r.won) ctx.bus.emit('match:won', { playerId, matchId });
        const n = texts.notifications.matchPrize;
        ctx.notify(playerId, EVENTS.NOTIFICATION, { notification: { kind: 'MATCH', title: localize(n.title, locale), body: fill(localize(n.body, locale), { gross, tax, net }), refId: matchId } });
      })();
    }
  };
}
