// @ts-check
// A simulated crypto market: prices move by a random walk (each asset's drift and volatility from the content, and
// now and then a crash, config.crypto.crash), the history is kept for the chart. Buying and selling cost a fee;
// every trade is recorded, so flipping (many trades, many fees) and holding can be compared.
import { SERVER_CONFIG } from '../../config.js';
import { AppError } from '../../plugins/errors.js';
import { roundCoins } from '../../economy/pricing.js';
import { addSeed } from '../../db/seed.js';
import { newId } from '../../lib/ids.js';
import { minutes } from '../../lib/clock.js';
import { between } from '../../lib/random.js';
import { localize } from '../../lib/text.js';

/** @typedef {import('../../../shared/src/types.js').CryptoAsset} CryptoAsset */
/** @typedef {import('../../../shared/src/types.js').CryptoHolding} CryptoHolding */

const K = SERVER_CONFIG.crypto;
const round = (v, decimals) => Math.round(v * 10 ** decimals) / 10 ** decimals;

/** A normal random number (Box–Muller). */
const gaussian = (rnd) => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());

addSeed('crypto', (ctx) => {
  const insert = ctx.db.prepare('INSERT OR IGNORE INTO crypto_prices (asset_id, t, price) VALUES (?, ?, ?)');
  const step = minutes(ctx.content.crypto.historyStepMinutes ?? K.stepMinutes);
  const now = ctx.clock.now();
  for (const a of ctx.content.crypto.assets) {
    a.history.forEach((price, i) => insert.run(a.id, ctx.clock.iso(now - (a.history.length - 1 - i) * step), price));
  }
});

export function createCryptoService(ctx, rnd = Math.random) {
  const { db, clock, content, ledger, outcomes, texts } = ctx;
  const q = {
    history: db.prepare('SELECT t, price FROM crypto_prices WHERE asset_id = ? ORDER BY t DESC LIMIT ?'),
    price: db.prepare('SELECT price FROM crypto_prices WHERE asset_id = ? ORDER BY t DESC LIMIT 1').pluck(),
    insert: db.prepare('INSERT OR REPLACE INTO crypto_prices (asset_id, t, price) VALUES (?, ?, ?)'),
    trim: db.prepare('DELETE FROM crypto_prices WHERE asset_id = ? AND t NOT IN (SELECT t FROM crypto_prices WHERE asset_id = ? ORDER BY t DESC LIMIT ?)'),
    holdings: db.prepare('SELECT * FROM crypto_holdings WHERE player_id = ? AND qty > 0 ORDER BY asset_id'),
    holding: db.prepare('SELECT * FROM crypto_holdings WHERE player_id = ? AND asset_id = ?'),
    hold: db.prepare(`INSERT INTO crypto_holdings (player_id, asset_id, qty, avg_price) VALUES (?, ?, ?, ?)
      ON CONFLICT(player_id, asset_id) DO UPDATE SET qty = excluded.qty, avg_price = excluded.avg_price`),
    trade: db.prepare('INSERT INTO crypto_trades (id, player_id, asset_id, side, qty, price, fee, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'),
  };

  /** @returns {CryptoAsset} */
  const asset = (a) => ({
    id: a.id, symbol: a.symbol, price: q.price.get(a.id), history: q.history.all(a.id, K.historyLength).reverse(),
  });
  /** @returns {CryptoHolding} */
  const holding = (row, assetId) => ({ assetId, qty: row?.qty ?? 0, avgPrice: row?.avg_price ?? 0 });

  return {
    market(player) {
      return {
        assets: content.crypto.assets.map(asset),
        holdings: q.holdings.all(player.id).map((h) => holding(h, h.asset_id)),
      };
    },

    trade(player, { assetId, side, qty: rawQty }) {
      const a = content.index.asset.get(assetId);
      if (!a) throw new AppError('NOT_FOUND', `asset ${assetId}`);
      const qty = round(rawQty, K.qtyDecimals);
      const price = q.price.get(assetId);
      const amount = roundCoins(qty * price);
      if (qty <= 0 || amount <= 0) throw new AppError('VALIDATION', 'too small');
      const fee = roundCoins(amount * K.feeRate);
      const own = q.holding.get(player.id, assetId);
      const L = player.locale;
      const values = { qty, symbol: a.symbol, amount, fee };
      let transaction;
      let lesson = 'cryptoBuy';
      db.transaction(() => {
        if (side === 'BUY') {
          [transaction] = ledger.applyMany([
            { playerId: player.id, amount: -amount, reasonCode: 'CRYPTO_BUY', description: ctx.describe('CRYPTO_BUY', L, values) },
            { playerId: player.id, amount: -fee, reasonCode: 'CRYPTO_FEE', description: ctx.describe('CRYPTO_FEE', L) },
          ]);
          const total = (own?.qty ?? 0) + qty;
          q.hold.run(player.id, assetId, total, ((own?.qty ?? 0) * (own?.avg_price ?? 0) + qty * price) / total);
        } else {
          if (!own || own.qty < qty) throw new AppError('CONFLICT', 'not enough to sell');
          [transaction] = ledger.applyMany([
            { playerId: player.id, amount, reasonCode: 'CRYPTO_SELL', description: ctx.describe('CRYPTO_SELL', L, values) },
            { playerId: player.id, amount: -fee, reasonCode: 'CRYPTO_FEE', description: ctx.describe('CRYPTO_FEE', L) },
          ]);
          q.hold.run(player.id, assetId, round(own.qty - qty, K.qtyDecimals), own.avg_price);
          const profit = amount - fee - roundCoins(qty * own.avg_price);
          Object.assign(values, { result: localize(texts.crypto[profit >= 0 ? 'gain' : 'loss'], L), profit: Math.abs(profit) });
          lesson = 'cryptoSell';
        }
        q.trade.run(newId('trade'), player.id, assetId, side, qty, price, fee, clock.iso());
      })();
      const coinsDelta = side === 'BUY' ? -(amount + fee) : amount - fee;
      return {
        holding: holding(q.holding.get(player.id, assetId), assetId),
        transaction,
        outcome: outcomes.lesson(lesson, L, { coinsDelta }, values),
      };
    },

    /** Cron: one step of every price. */
    tick() {
      const t = clock.iso();
      db.transaction(() => {
        for (const a of content.crypto.assets) {
          let price = q.price.get(a.id) * Math.exp(a.drift + a.volatility * gaussian(rnd));
          if (rnd() < K.crash.chance) price *= 1 - between(rnd, K.crash.minDrop, K.crash.maxDrop);
          q.insert.run(a.id, t, Math.max(K.minPrice, round(price, K.priceDecimals)));
          q.trim.run(a.id, a.id, K.historyLength);
        }
      })();
    },
  };
}
