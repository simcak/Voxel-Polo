// @ts-check
export function createAuctionRepository(db) {
  const q = {
    open: db.prepare("SELECT * FROM auctions WHERE status = 'OPEN' AND (? IS NULL OR world_id = ?) ORDER BY ends_at"),
    get: db.prepare('SELECT * FROM auctions WHERE id = ?'),
    ended: db.prepare("SELECT * FROM auctions WHERE status = 'OPEN' AND ends_at <= ?"),
    busy: db.prepare(`SELECT building_id FROM auctions WHERE status = 'OPEN' AND world_id = ?
      UNION SELECT building_id FROM businesses WHERE status = 'ACTIVE' AND building_id LIKE ? || ':%'`).pluck(),
    insert: db.prepare(`INSERT INTO auctions (id, world_id, building_id, x, y, z, district_tier, starting_price, current_bid, min_step,
      leader_id, ends_at, lease_hours, status, created_at) VALUES (@id, @world_id, @building_id, @x, @y, @z, @district_tier,
      @starting_price, @current_bid, @min_step, NULL, @ends_at, @lease_hours, 'OPEN', @created_at)`),
    // Only from the state the bid saw: two bids at once, one wins.
    lead: db.prepare("UPDATE auctions SET current_bid = ?, leader_id = ? WHERE id = ? AND current_bid = ? AND status = 'OPEN'"),
    bid: db.prepare('INSERT INTO bids (id, auction_id, player_id, amount, created_at) VALUES (?, ?, ?, ?, ?)'),
    settle: db.prepare("UPDATE auctions SET status = 'SETTLED' WHERE id = ? AND status = 'OPEN'"),
  };
  return {
    open: (worldId = null) => q.open.all(worldId, worldId),
    get: (id) => q.get.get(id) ?? null,
    ended: (now) => q.ended.all(now),
    busyBuildings: (worldId) => new Set(q.busy.all(worldId, worldId)),
    insert: (row) => q.insert.run(row),
    lead: (id, amount, leaderId, seenBid) => q.lead.run(amount, leaderId, id, seenBid).changes === 1,
    addBid: (...a) => q.bid.run(...a),
    settle: (id) => q.settle.run(id).changes === 1,
  };
}
