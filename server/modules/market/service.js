// @ts-check
// The market: fixed places of a city with a specialization. A player rents a place (paid to the game) and sells
// items of the inventory there; several sellers share a place. Buyers see only offers, never who sells (offers of
// the same item at the same price are one), and an offer has no free text. Branches of the game sell honest and
// obviously bogus products and look like any other shop (isOfficialBranch and isScam stay on the server).
import { SERVER_CONFIG } from '../../config.js';
import { AppError } from '../../plugins/errors.js';
import { percent, priceBreakdown, priceOfQty, roundCoins } from '../../economy/pricing.js';
import { newId } from '../../lib/ids.js';
import { hours } from '../../lib/clock.js';
import { localize } from '../../lib/text.js';
import { createMarketRepository } from './repository.js';

/** @typedef {import('../../../shared/src/types.js').ShopLocation} ShopLocation */
/** @typedef {import('../../../shared/src/types.js').MarketOffer} MarketOffer */

const M = SERVER_CONFIG.market;
const DAY_HOURS = 24;

export function createMarketService(ctx) {
  const { db, clock, content, ledger, outcomes } = ctx;
  const repo = createMarketRepository(db);

  const shopOf = (id) => {
    const shop = content.index.shop.get(id);
    if (!shop) throw new AppError('NOT_FOUND', `location ${id}`);
    return shop;
  };

  /** @returns {ShopLocation} */
  const location = (s, locale) => ({
    id: s.id, worldId: s.worldId, name: localize(s.name, locale), specialization: s.specialization, position: s.position,
    districtTier: s.districtTier, rentPerDay: s.rentPerDay,
  });

  /** One offer as buyers see it: the group of equal offers, its stock summed. @returns {MarketOffer} */
  function view(row, locale) {
    const group = repo.group(row);
    return {
      id: group[0]?.id ?? row.id,
      locationId: row.location_id,
      item: ctx.itemRef(row.item_id, locale),
      price: priceBreakdown(row.base_price, row.vat_kind, row.fees),
      stock: group.reduce((sum, o) => sum + o.stock, 0),
    };
  }

  const rentalActive = (playerId, locationId) => {
    const r = repo.rental(playerId, locationId);
    return !!r && r.ends_at > clock.iso();
  };

  return {
    rentalActive,

    locations(worldId, locale) {
      return content.shops.filter((s) => !worldId || s.worldId === worldId).map((s) => location(s, locale));
    },

    offers(locationId, locale) {
      shopOf(locationId);
      const seen = new Set();
      const out = [];
      for (const row of repo.offers(locationId)) {
        const key = [row.item_id, row.base_price, row.fees, row.vat_kind].join('|');
        if (seen.has(key)) continue;
        seen.add(key);
        out.push(view(row, locale));
      }
      return out;
    },

    /** A player's offer: items from the inventory at a rented place. */
    create(player, { locationId, itemId, qty, basePrice }) {
      shopOf(locationId);
      if (!content.index.item.has(itemId)) throw new AppError('NOT_FOUND', `item ${itemId}`);
      if (!rentalActive(player.id, locationId)) throw new AppError('CONFLICT', 'rent the place first');
      if (repo.sellerOffers(player.id) >= M.maxOffersPerPlayer) throw new AppError('CONFLICT', 'too many offers');
      const id = newId('offer');
      db.transaction(() => {
        ctx.inventory.take(player.id, itemId, qty);
        repo.insert(id, locationId, player.id, itemId, basePrice, roundCoins(basePrice * M.feeRate), M.vat, qty, clock.iso());
      })();
      return view(repo.offer(id), player.locale);
    },

    /** Buys `qty` pieces of an offer (oldest equal offers first). The seller's income is taxed. */
    buy(player, offerId, qty) {
      const first = repo.offer(offerId);
      if (!first) throw new AppError('NOT_FOUND', `offer ${offerId}`);
      const group = repo.group(first).filter((o) => o.seller_id !== player.id);
      if (group.reduce((sum, o) => sum + o.stock, 0) < qty) throw new AppError('CONFLICT', 'not enough in stock');
      const item = content.index.item.get(first.item_id);
      const price = priceOfQty(priceBreakdown(first.base_price, first.vat_kind, first.fees), qty);
      const name = localize(item.name, player.locale);
      const transaction = db.transaction(() => {
        const entries = [
          { playerId: player.id, amount: -price.basePrice, reasonCode: 'PURCHASE', description: ctx.describe('PURCHASE', player.locale, { item: name }) },
          { playerId: player.id, amount: -price.vatAmount, reasonCode: 'VAT', description: ctx.describe('VAT', player.locale) },
        ];
        if (price.fees) entries.push({ playerId: player.id, amount: -price.fees, reasonCode: 'MARKET_FEE', description: ctx.describe('MARKET_FEE', player.locale) });
        const [tx] = ledger.applyMany(entries);
        let left = qty;
        for (const o of group) {
          if (!left) break;
          const part = Math.min(left, o.stock);
          if (!repo.take(o.id, part)) throw new AppError('CONFLICT', 'sold out');
          left -= part;
          if (o.seller_id) {
            const seller = ctx.players.get(o.seller_id);
            ctx.payIncome(o.seller_id, { gross: o.base_price * part, reasonCode: 'SALE', description: ctx.describe('SALE', seller.locale, { item: localize(item.name, seller.locale) }) });
          }
        }
        ctx.inventory.add(player.id, first.item_id, qty);
        return tx;
      })();
      const money = { coinsDelta: -price.total };
      const outcome = item.isScam
        ? outcomes.lesson('purchaseScam', player.locale, money, { total: price.total })
        : outcomes.lesson('purchase', player.locale, money, { total: price.total, basePrice: price.basePrice, vatPercent: percent(price.vatRate), vatAmount: price.vatAmount, fees: price.fees });
      return { offer: view(first, player.locale), transaction, outcome };
    },

    /**
     * Rents a scooter for some hours instead of buying it: a service with VAT, its look only (no effect on the physics).
     * The outcome compares it with buying.
     */
    rentScooter(player, itemId, rentHours) {
      const item = content.index.item.get(itemId);
      if (item?.kind !== 'SCOOTER') throw new AppError('NOT_FOUND', `scooter ${itemId}`);
      const perHour = Math.max(SERVER_CONFIG.pricing.coinStep, roundCoins(item.basePrice * M.scooterHourShare));
      const price = priceBreakdown(perHour * rentHours, /** @type {keyof typeof import('../../../shared/src/constants.js').TAX_RATES} */ (M.vat));
      const name = localize(item.name, player.locale);
      db.transaction(() => ledger.applyMany([
        { playerId: player.id, amount: -price.basePrice, reasonCode: 'PURCHASE', description: ctx.describe('SCOOTER_RENT', player.locale, { item: name, hours: rentHours }) },
        { playerId: player.id, amount: -price.vatAmount, reasonCode: 'VAT', description: ctx.describe('VAT', player.locale) },
      ]))();
      const values = { item: name, hours: rentHours, total: price.total, buy: item.basePrice, breakEven: Math.ceil(item.basePrice / perHour) };
      const outcome = outcomes.lesson('scooterRent', player.locale, { coinsDelta: -price.total }, values);
      return { rental: { itemId, endsAt: clock.iso(clock.now() + hours(rentHours)) }, outcome };
    },

    /** Rents a place for config.market.rentDays (from now, or after the current rental). */
    rent(player, locationId) {
      const shop = shopOf(locationId);
      const amount = shop.rentPerDay * M.rentDays;
      const current = repo.rental(player.id, locationId);
      const from = Math.max(clock.now(), current ? Date.parse(current.ends_at) : 0);
      const endsAt = clock.iso(from + hours(M.rentDays * DAY_HOURS));
      const place = localize(shop.name, player.locale);
      db.transaction(() => {
        ledger.apply(player.id, { amount: -amount, reasonCode: 'RENT', description: ctx.describe('RENT', player.locale, { place }) });
        repo.rent(player.id, locationId, shop.rentPerDay, endsAt);
      })();
      const outcome = outcomes.lesson('rent', player.locale, { coinsDelta: -amount }, { place, rentPerDay: shop.rentPerDay });
      return { rental: { locationId, endsAt, rentPerDay: shop.rentPerDay }, outcome };
    },

    /** Cron: the game's own offers get their stock of the content back. */
    restock() {
      for (const o of content.offers) repo.restock(o.id, o.stock);
    },
  };
}
