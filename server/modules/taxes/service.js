// @ts-check
// Taxes. Rewards, prizes and decisions are taxed at once (withheld: gross, tax and net on one transaction). Income of
// the business path (config.taxes.liableReasons) arrives gross and makes a tax liability with a due date. After it
// the player has the restrictions (NO_BOOST, NO_SKINS, SLOWED) and a late fee of LATE_FEE_RATE is added every
// config.taxes.lateFeeEveryHours, until POST /taxes/pay settles debt and fees.
import { LATE_FEE_RATE, RESTRICTIONS } from '../../../shared/src/constants.js';
import { EVENTS } from '../../../shared/src/events.js';
import { SERVER_CONFIG } from '../../config.js';
import { AppError } from '../../plugins/errors.js';
import { roundCoins, taxIncome } from '../../economy/pricing.js';
import { newId } from '../../lib/ids.js';
import { hours } from '../../lib/clock.js';
import { fill, localize } from '../../lib/text.js';
import { createTaxRepository } from './repository.js';

/** @typedef {import('../../../shared/src/types.js').TaxState} TaxState */

const T = SERVER_CONFIG.taxes;
const LIABLE = new Set(T.liableReasons);

export function createTaxService(ctx) {
  const { db, clock, ledger, players, outcomes, texts } = ctx;
  const repo = createTaxRepository(db);
  const text = (key, locale, values) => fill(localize(texts.taxes[key], locale), values);
  const dateOf = (iso, locale) => new Date(iso).toLocaleDateString(locale);

  function notifyNote(playerId, kind, key, values) {
    const { locale } = players.get(playerId);
    const n = texts.notifications[key];
    ctx.notify(playerId, EVENTS.NOTIFICATION, { notification: { kind, title: fill(localize(n.title, locale), values), body: fill(localize(n.body, locale), values) } });
  }

  function setRestrictions(playerId, list) {
    players.setRestrictions(playerId, list);
    ctx.notify(playerId, EVENTS.RESTRICTIONS_UPDATED, { restrictions: list });
    ctx.bus.emit('restrictions:changed', { playerId, restrictions: list });
  }

  /** @returns {TaxState} */
  function state(player) {
    const unpaid = repo.unpaid(player.id);
    const now = clock.iso();
    const taxDebt = unpaid.reduce((sum, l) => sum + l.amount, 0);
    const lateFee = unpaid.reduce((sum, l) => sum + l.late_fee, 0);
    const breakdown = unpaid.map((l) => ({
      label: text('liability', player.locale, { reason: localize(texts.taxes.reasons[l.reason_code], player.locale), gross: l.gross_amount }),
      amount: l.amount,
    }));
    if (lateFee) breakdown.push({ label: text('lateFee', player.locale), amount: lateFee });
    /** @type {TaxState} */
    const out = { taxDebt, lateFee, isOverdue: unpaid.some((l) => l.due_at < now), breakdown };
    if (unpaid.length) out.dueAt = unpaid[0].due_at;
    return out;
  }

  return {
    state,

    /**
     * Taxed income (ctx.payIncome): withheld at once, or (business path) paid gross with a liability.
     * @returns {{ transaction: object, gross: number, tax: number, net: number }}
     */
    payIncome(playerId, { gross, reasonCode, description }) {
      const { tax, net } = taxIncome(gross);
      if (!LIABLE.has(reasonCode)) {
        const transaction = ledger.apply(playerId, { amount: net, reasonCode, grossAmount: gross, taxAmount: tax, netAmount: net, description });
        return { transaction, gross, tax, net };
      }
      const transaction = ledger.apply(playerId, { amount: gross, reasonCode, grossAmount: gross, description });
      if (tax > 0) {
        const dueAt = clock.iso(clock.now() + hours(T.dueHours));
        repo.insert(newId('tax'), playerId, reasonCode, gross, tax, clock.iso(), dueAt);
        notifyNote(playerId, 'TAX', 'taxDue', { gross, tax, dueDate: dateOf(dueAt, players.get(playerId).locale) });
      }
      return { transaction, gross, tax, net };
    },

    /** POST /taxes/pay: the debt and the late fees; the restrictions go. */
    pay(player) {
      const before = state(player);
      const total = before.taxDebt + before.lateFee;
      if (!total) throw new AppError('CONFLICT', 'nothing to pay');
      db.transaction(() => {
        const entries = [{ playerId: player.id, amount: -before.taxDebt, reasonCode: 'TAX_PAYMENT', description: ctx.describe('TAX_PAYMENT', player.locale) }];
        if (before.lateFee) entries.push({ playerId: player.id, amount: -before.lateFee, reasonCode: 'LATE_FEE', description: ctx.describe('LATE_FEE', player.locale) });
        ledger.applyMany(entries);
        repo.payAll(player.id, clock.iso());
        if (players.restrictions(players.get(player.id)).length) setRestrictions(player.id, []);
      })();
      ctx.bus.emit('taxes:paid', { playerId: player.id });
      const outcome = outcomes.lesson('taxPaid', player.locale, { coinsDelta: -total }, { taxDebt: before.taxDebt, lateFee: before.lateFee });
      return { taxes: state(player), outcome };
    },

    /** POST /taxes/return: income before and after tax, what is still to pay. */
    taxReturn(player) {
      const incomes = repo.incomes(player.id, T.liableReasons);
      const income = incomes.reduce((sum, r) => sum + r.gross, 0);
      const withheld = incomes.reduce((sum, r) => sum + r.withheld, 0);
      const owed = repo.owedTotal(player.id);
      const taxes = state(player);
      const L = player.locale;
      taxes.breakdown = [
        { label: text('incomeGross', L), amount: income },
        { label: text('withheld', L), amount: withheld },
        { label: text('owed', L), amount: taxes.taxDebt },
        { label: text('incomeNet', L), amount: income - withheld - owed },
      ];
      const values = { income, tax: withheld + owed, taxDebt: taxes.taxDebt, dueDate: taxes.dueAt ? dateOf(taxes.dueAt, L) : '–' };
      return { taxes, outcome: outcomes.lesson('taxReturn', L, { coinsDelta: 0 }, values) };
    },

    /** Cron: overdue liabilities get their late fee (every lateFeeEveryHours) and the player the restrictions. */
    checkOverdue() {
      const now = clock.now();
      const touched = new Set();
      db.transaction(() => {
        for (const l of repo.overdue(clock.iso(now))) {
          const last = l.last_fee_at ? Date.parse(l.last_fee_at) : null;
          if (last !== null && now - last < hours(T.lateFeeEveryHours)) continue;
          repo.addFee(l.id, roundCoins(l.amount * LATE_FEE_RATE), clock.iso(now));
          touched.add(l.player_id);
        }
      })();
      for (const playerId of touched) {
        const row = players.get(playerId);
        if (!players.restrictions(row).length) setRestrictions(playerId, [...RESTRICTIONS]);
        const s = state(row);
        notifyNote(playerId, 'TAX', 'taxOverdue', { taxDebt: s.taxDebt, lateFee: s.lateFee });
      }
      return touched.size;
    },
  };
}
