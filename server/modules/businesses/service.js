// @ts-check
// The business path: the winner of an auction runs a business in the building for its lease. They pick an idea
// from a list (no free text) and pay its start cost; every business day brings revenue (seeded in the idea's range,
// a risky idea varies more), the daily fees and income tax to pay later (a tax liability). A player may run several.
import { EVENTS } from '../../../shared/src/events.js';
import { SERVER_CONFIG } from '../../config.js';
import { AppError } from '../../plugins/errors.js';
import { roundCoins, taxIncome } from '../../economy/pricing.js';
import { newId } from '../../lib/ids.js';
import { hours } from '../../lib/clock.js';
import { between, seeded } from '../../lib/random.js';
import { fill, localize } from '../../lib/text.js';
import { createBusinessRepository } from './repository.js';

/** @typedef {import('../../../shared/src/types.js').Business} Business */
/** @typedef {import('../../../shared/src/types.js').BusinessIdea} BusinessIdea */

const B = SERVER_CONFIG.businesses;

/** @returns {Business} */
function toBusiness(row) {
  /** @type {Business} */
  const b = { id: row.id, buildingId: row.building_id, ownerId: row.owner_id, leaseEndsAt: row.lease_ends_at, dailyFees: row.daily_fees, revenueToday: row.revenue_today };
  if (row.idea_id) b.ideaId = row.idea_id; // left out until the owner picks one
  return b;
}

export function createBusinessService(ctx) {
  const { db, clock, content, ledger, players, outcomes, texts, bus } = ctx;
  const repo = createBusinessRepository(db);

  function notify(playerId, kind, title, body, refId) {
    ctx.notify(playerId, EVENTS.NOTIFICATION, { notification: { kind, title, body, refId } });
  }

  bus.on('auction:won', ({ playerId, auction }) => {
    const now = clock.now();
    repo.insert(newId('business'), auction.buildingId, playerId, clock.iso(now + hours(auction.leaseHours)), clock.iso(now), clock.iso(now));
  });

  /** One business day (or the part of it until the lease ends). */
  function settleDay(b, dayEnd) {
    const idea = content.index.idea.get(b.idea_id);
    const owner = players.get(b.owner_id);
    const share = (dayEnd - Date.parse(b.day_started_at)) / hours(B.dayHours);
    const [min, max] = idea.revenuePerDay;
    const gross = roundCoins(between(seeded(`${b.id}:${b.day_started_at}`), min, max) * share);
    const fees = roundCoins(idea.dailyFees * share);
    const ideaName = localize(idea.title, owner.locale);
    db.transaction(() => {
      if (gross > 0) ctx.payIncome(owner.id, { gross, reasonCode: 'BUSINESS_REVENUE', description: ctx.describe('BUSINESS_REVENUE', owner.locale, { idea: idea.title }) });
      if (fees > 0) ledger.apply(owner.id, { amount: -fees, reasonCode: 'BUSINESS_FEES', description: ctx.describe('BUSINESS_FEES', owner.locale, { idea: idea.title }) });
      repo.day(b.id, gross, clock.iso(dayEnd));
    })();
    const { tax } = taxIncome(gross);
    const o = outcomes.lesson('businessDay', owner.locale, { coinsDelta: gross - fees }, { idea: ideaName, gross, fees, tax, net: gross - fees - tax });
    notify(owner.id, 'REWARD', o.title, o.explanation, b.id);
  }

  return {
    list: (player) => repo.mine(player.id).map(toBusiness),

    /** @returns {BusinessIdea[]} */
    ideas: (locale) => content.ideas.map((i) => ({
      id: i.id, title: localize(i.title, locale), summary: localize(i.summary, locale), specialization: i.specialization,
      startCost: i.startCost, dailyFees: i.dailyFees, risk: i.risk,
    })),

    /** The owner picks an idea for the building and pays its start cost. @returns {{ business: Business, outcome: object }} */
    chooseIdea(player, id, ideaId) {
      const row = repo.get(id, player.id);
      if (!row || row.status !== 'ACTIVE') throw new AppError('NOT_FOUND', `business ${id}`);
      const idea = content.index.idea.get(ideaId);
      if (!idea) throw new AppError('NOT_FOUND', `idea ${ideaId}`);
      const name = localize(idea.title, player.locale);
      db.transaction(() => {
        if (!repo.setIdea(id, ideaId, idea.dailyFees)) throw new AppError('CONFLICT', 'idea already chosen');
        ledger.apply(player.id, { amount: -idea.startCost, reasonCode: 'BUSINESS_FEES', description: ctx.describe('BUSINESS_START', player.locale, { idea: idea.title }) });
      })();
      ctx.bus.emit('business:started', { playerId: player.id, ideaId });
      const outcome = outcomes.lesson('businessStart', player.locale, { coinsDelta: -idea.startCost }, { idea: name, startCost: idea.startCost, dailyFees: idea.dailyFees });
      return { business: toBusiness(repo.get(id, player.id)), outcome };
    },

    /** Cron: business days that are over are settled; ended leases close the business. */
    tick() {
      const now = clock.now();
      for (const b of repo.active()) {
        const leaseEnd = Date.parse(b.lease_ends_at);
        const dayEnd = Math.min(Date.parse(b.day_started_at) + hours(B.dayHours), leaseEnd);
        if (now < dayEnd) continue;
        if (b.idea_id) settleDay(b, dayEnd);
        else repo.day(b.id, 0, clock.iso(dayEnd));
        if (dayEnd >= leaseEnd) {
          repo.end(b.id);
          const { locale } = players.get(b.owner_id);
          const n = texts.notifications.leaseEnded;
          notify(b.owner_id, 'INFO', localize(n.title, locale), fill(localize(n.body, locale), { buildingId: b.building_id }), b.id);
        }
      }
    },
  };
}
