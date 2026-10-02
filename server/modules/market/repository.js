// @ts-check
export function createMarketRepository(db) {
  const q = {
    offers: db.prepare('SELECT * FROM market_offers WHERE location_id = ? AND stock > 0 ORDER BY created_at, rowid'),
    offer: db.prepare('SELECT * FROM market_offers WHERE id = ?'),
    group: db.prepare(`SELECT * FROM market_offers WHERE location_id = ? AND item_id = ? AND base_price = ? AND fees = ? AND vat_kind = ?
      AND stock > 0 ORDER BY created_at, rowid`),
    insert: db.prepare(`INSERT INTO market_offers (id, location_id, seller_id, item_id, base_price, fees, vat_kind, stock, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`),
    take: db.prepare('UPDATE market_offers SET stock = stock - ? WHERE id = ? AND stock >= ?'),
    stock: db.prepare('UPDATE market_offers SET stock = ? WHERE id = ? AND seller_id IS NULL'),
    sellerOffers: db.prepare('SELECT COUNT(*) FROM market_offers WHERE seller_id = ? AND stock > 0').pluck(),
    rental: db.prepare('SELECT * FROM rentals WHERE player_id = ? AND location_id = ?'),
    rent: db.prepare(`INSERT INTO rentals (player_id, location_id, rent_per_day, ends_at) VALUES (?, ?, ?, ?)
      ON CONFLICT(player_id, location_id) DO UPDATE SET rent_per_day = excluded.rent_per_day, ends_at = excluded.ends_at`),
  };
  return {
    offers: (locationId) => q.offers.all(locationId),
    offer: (id) => q.offer.get(id) ?? null,
    /** Every offer of the same item at the same price and place (sellers do not matter: anonymous market). */
    group: (o) => q.group.all(o.location_id, o.item_id, o.base_price, o.fees, o.vat_kind),
    insert: (...a) => q.insert.run(...a),
    take: (id, qty) => q.take.run(qty, id, qty).changes === 1,
    restock: (id, stock) => q.stock.run(stock, id),
    sellerOffers: (playerId) => q.sellerOffers.get(playerId),
    rental: (playerId, locationId) => q.rental.get(playerId, locationId) ?? null,
    rent: (...a) => q.rent.run(...a),
  };
}
