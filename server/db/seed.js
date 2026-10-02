// @ts-check
// The first data of a new database, from the content (shared/fixtures and server/content). Each part runs once
// (a meta key), so starting the server again changes nothing.
import { getMeta, setMeta } from './db.js';
import { hours } from '../lib/clock.js';

const SEEDS = {
  /** The game's own offers at the market places (seller NULL). */
  offers(ctx) {
    const insert = ctx.db.prepare(`INSERT OR IGNORE INTO market_offers (id, location_id, seller_id, item_id, base_price, fees, vat_kind, stock, created_at)
      VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?)`);
    for (const o of ctx.content.offers) insert.run(o.id, o.locationId, o.itemId, o.basePrice, o.fees, o.vat, o.stock, ctx.clock.iso());
  },
  /** Auctions of the fixtures, ending `endsInHours` from now. */
  auctions(ctx) {
    const insert = ctx.db.prepare(`INSERT OR IGNORE INTO auctions (id, world_id, building_id, x, y, z, district_tier, starting_price, current_bid,
      min_step, leader_id, ends_at, lease_hours, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, 'OPEN', ?)`);
    const now = ctx.clock.now();
    for (const a of ctx.content.auctions) {
      insert.run(a.id, a.worldId, a.buildingId, a.position.x, a.position.y, a.position.z, a.districtTier, a.startingPrice, a.currentBid,
        a.minStep, ctx.clock.iso(now + hours(a.endsInHours)), a.leaseHours, ctx.clock.iso(now));
    }
  },
};

/** Adds a seed (modules with their own first data register here). */
export function addSeed(name, run) {
  SEEDS[name] = run;
}

export function seed(ctx) {
  for (const [name, run] of Object.entries(SEEDS)) {
    const key = `seed:${name}`;
    if (getMeta(ctx.db, key)) continue;
    ctx.db.transaction(() => {
      run(ctx);
      setMeta(ctx.db, key, ctx.clock.iso());
    })();
  }
}
