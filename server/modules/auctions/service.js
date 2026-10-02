// @ts-check
// Auctions of buildings. Every config.auctions.intervalHours each city puts up config.auctions.perWorld real houses
// of its plan (cityPlan(...).houses, the same houses every client builds): buildingId '<worldId>:<index>', the
// position is the house's centre, the price band comes from DISTRICT_TIERS (nearer the arena = dearer). A bid is
// held from the wallet; whoever is outbid gets theirs back. The winner runs a business there for leaseHours.
import { EVENTS } from '../../../shared/src/events.js';
import { SERVER_CONFIG } from '../../config.js';
import { AppError } from '../../plugins/errors.js';
import { getMeta, setMeta } from '../../db/db.js';
import { newId } from '../../lib/ids.js';
import { hours } from '../../lib/clock.js';
import { seeded } from '../../lib/random.js';
import { fill, localize } from '../../lib/text.js';
import { districtTier, housesOf, worldIds } from '../../lib/worldGeometry.js';
import { createAuctionRepository } from './repository.js';

/** @typedef {import('../../../shared/src/types.js').Auction} Auction */

const A = SERVER_CONFIG.auctions;
const LAST_ROUND = 'auctions:lastRound';

/** @returns {Auction} */
export const toAuction = (row) => ({
  id: row.id, worldId: row.world_id, buildingId: row.building_id, position: { x: row.x, y: row.y, z: row.z },
  districtTier: row.district_tier, startingPrice: row.starting_price, currentBid: row.current_bid, minStep: row.min_step,
  endsAt: row.ends_at, leaseHours: row.lease_hours,
});

export function createAuctionService(ctx) {
  const { db, clock, ledger, players, texts, bus } = ctx;
  const repo = createAuctionRepository(db);
  const worlds = () => A.worlds ?? worldIds();

  function notifyNote(playerId, kind, key, values, refId) {
    const { locale } = players.get(playerId);
    const n = texts.notifications[key];
    ctx.notify(playerId, EVENTS.NOTIFICATION, { notification: { kind, title: localize(n.title, locale), body: fill(localize(n.body, locale), values), refId } });
  }
  const changed = (row) => bus.emit('auction:updated', toAuction(row));

  /** A round: new auctions in every city (seeded by the time, so it is the same pick on a re-run). */
  function openRound() {
    const now = clock.now();
    for (const worldId of worlds()) {
      const busy = repo.busyBuildings(worldId);
      const houses = housesOf(worldId);
      const candidates = houses.map((h, i) => i).filter((i) => houses[i].w * houses[i].d >= A.minFootprint && !busy.has(`${worldId}:${i}`));
      const rnd = seeded(`${worldId}:${clock.iso(now)}`);
      for (let n = 0; n < A.perWorld && candidates.length; n++) {
        const [index] = candidates.splice(Math.floor(rnd() * candidates.length), 1);
        const h = houses[index];
        const tier = districtTier(h);
        const row = {
          id: newId('auction'), world_id: worldId, building_id: `${worldId}:${index}`, x: h.x, y: h.ground, z: h.z, district_tier: tier,
          starting_price: A.startingPrice[tier], current_bid: A.startingPrice[tier], min_step: A.minStep,
          ends_at: clock.iso(now + hours(A.durationHours)), lease_hours: A.leaseHours, created_at: clock.iso(now),
        };
        repo.insert(row);
        changed(repo.get(row.id));
      }
    }
    setMeta(db, LAST_ROUND, clock.iso(now));
  }

  /** Ended auctions: the winner gets the building as a business. */
  function settle() {
    for (const row of repo.ended(clock.iso())) {
      db.transaction(() => {
        if (!repo.settle(row.id) || !row.leader_id) return;
        bus.emit('auction:won', { playerId: row.leader_id, auction: toAuction(row) });
        notifyNote(row.leader_id, 'AUCTION', 'auctionWon', { leaseHours: row.lease_hours }, row.building_id);
      })();
    }
  }

  return {
    openRound,
    settle,

    list: (worldId) => repo.open(worldId).map(toAuction),

    bid(player, id, amount) {
      const row = repo.get(id);
      if (!row) throw new AppError('NOT_FOUND', `auction ${id}`);
      if (row.status !== 'OPEN' || row.ends_at <= clock.iso()) throw new AppError('CONFLICT', 'auction over');
      if (row.leader_id === player.id) throw new AppError('CONFLICT', 'you lead already');
      const min = row.leader_id ? row.current_bid + row.min_step : row.current_bid;
      if (amount < min) throw new AppError('VALIDATION', `at least ${min}`);
      db.transaction(() => {
        if (!repo.lead(id, amount, player.id, row.current_bid)) throw new AppError('CONFLICT', 'someone bid first');
        ledger.apply(player.id, { amount: -amount, reasonCode: 'AUCTION_WON', description: ctx.describe('AUCTION_WON', player.locale, { buildingId: row.building_id }) });
        repo.addBid(newId('bid'), id, player.id, amount, clock.iso());
        if (row.leader_id) {
          const { locale } = players.get(row.leader_id);
          // CONTRACT-REQUEST: docs/contract-requests/backend-auction-reasons.md (AUCTION_BID, AUCTION_REFUND)
          ledger.apply(row.leader_id, { amount: row.current_bid, reasonCode: 'AUCTION_WON', description: ctx.describe('AUCTION_REFUND', locale, { buildingId: row.building_id }) });
          notifyNote(row.leader_id, 'AUCTION', 'outbid', { amount: row.current_bid, currentBid: amount }, row.id);
        }
      })();
      const after = repo.get(id);
      changed(after);
      return toAuction(after);
    },

    /** Cron: settle what ended; open a new round when it is due. */
    tick() {
      settle();
      const last = getMeta(db, LAST_ROUND);
      if (!last || clock.now() - Date.parse(last) >= hours(A.intervalHours)) openRound();
    },
  };
}
