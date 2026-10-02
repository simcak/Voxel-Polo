// @ts-check
// Loans: offers of four kinds of lenders for the asked amount (rates from the content: interest, APR = RPSN, fees,
// term, payment interval, pros, risks), the schedule, repayments and the cron of due dates. Simple interest over the
// term on the ACT/360 convention, fees spread over the installments (as the offers of the fixtures are computed).
// At a due date the installment is paid from the wallet when it can be (a standing order); otherwise it is late and
// the lender's penalty (config.loans.lateFeeRate) is added to it.
import { EVENTS } from '../../../shared/src/events.js';
import { SERVER_CONFIG } from '../../config.js';
import { AppError } from '../../plugins/errors.js';
import { percent, roundCoins } from '../../economy/pricing.js';
import { newId } from '../../lib/ids.js';
import { hours } from '../../lib/clock.js';
import { fill, localize } from '../../lib/text.js';
import { createLoanRepository } from './repository.js';

/** @typedef {import('../../../shared/src/types.js').LoanOffer} LoanOffer */
/** @typedef {import('../../../shared/src/types.js').Loan} Loan */

const L = SERVER_CONFIG.loans;
const OFFER_SEPARATOR = ':';
/** What is still to pay of an installment. */
const left = (i) => i.amount - i.paid;

/** The installments of a template for `amount`: whole coins, the last one takes the rounding. */
export function installmentsOf(t, amount) {
  const count = Math.max(1, Math.round(t.termDays / t.paymentEveryDays));
  const total = roundCoins(amount * (1 + (t.interestRate * t.termDays) / L.daysPerYear) + t.fees);
  const each = roundCoins(total / count);
  const list = Array.from({ length: count }, (_, i) => (i < count - 1 ? each : total - each * (count - 1)));
  return { count, total, each, list };
}

export function createLoanService(ctx) {
  const { db, clock, content, ledger, players, outcomes, texts } = ctx;
  const repo = createLoanRepository(db);

  const templateOf = (offerId) => {
    const [id, raw] = String(offerId).split(OFFER_SEPARATOR);
    const amount = Number(raw);
    const t = content.index.loan.get(id);
    if (!t || !Number.isInteger(amount) || amount < L.minAmount || amount > L.maxAmount) throw new AppError('NOT_FOUND', `offer ${offerId}`);
    return { t, amount };
  };

  /** @returns {LoanOffer} */
  function offer(t, amount, locale) {
    return {
      id: `${t.id}${OFFER_SEPARATOR}${amount}`,
      lenderType: t.lenderType,
      amount,
      interestRate: t.interestRate,
      apr: t.apr,
      fees: t.fees,
      termDays: t.termDays,
      installment: installmentsOf(t, amount).each,
      risks: t.risks.map((r) => localize(r, locale)),
      pros: t.pros.map((p) => localize(p, locale)),
    };
  }

  /** @returns {Loan} */
  function view(row) {
    const schedule = repo.schedule(row.id);
    const open = schedule.filter((i) => !i.paid_at);
    return {
      id: row.id,
      offerId: row.offer_id,
      principal: row.principal,
      remaining: open.reduce((sum, i) => sum + left(i), 0),
      nextDueAt: (open[0] ?? schedule[schedule.length - 1]).due_at,
      status: row.status,
      schedule: schedule.map((i) => ({ dueAt: i.due_at, amount: i.amount })),
    };
  }

  /** Pays `amount` off the open installments in order; updates the status. */
  function payOff(row, amount, locale) {
    let rest = amount;
    for (const i of repo.schedule(row.id).filter((x) => !x.paid_at)) {
      if (rest <= 0) break;
      const part = Math.min(rest, left(i));
      repo.pay(row.id, i.idx, part, clock.iso());
      rest -= part;
    }
    const lender = localize(content.index.loan.get(row.offer_id.split(OFFER_SEPARATOR)[0]).lender, locale);
    ledger.apply(row.player_id, { amount: -amount, reasonCode: 'LOAN_REPAYMENT', description: ctx.describe('LOAN_REPAYMENT', locale, { lender }) });
    const open = repo.schedule(row.id).filter((x) => !x.paid_at);
    const late = open.some((i) => i.late_at);
    repo.setStatus(row.id, open.length ? (late ? 'LATE' : 'ACTIVE') : 'PAID');
  }

  function note(playerId, key, values) {
    const { locale } = players.get(playerId);
    const n = texts.notifications[key];
    ctx.notify(playerId, EVENTS.NOTIFICATION, { notification: { kind: 'WARNING', title: localize(n.title, locale), body: fill(localize(n.body, locale), values) } });
  }

  return {
    offers: (player, amount) => {
      if (!Number.isInteger(amount) || amount < L.minAmount || amount > L.maxAmount) throw new AppError('VALIDATION', 'amount');
      return content.loanTemplates.map((t) => offer(t, amount, player.locale));
    },

    take(player, offerId) {
      const { t, amount } = templateOf(offerId);
      if (repo.activeCount(player.id) >= L.maxActive) throw new AppError('CONFLICT', 'too many loans');
      // A bank checks the borrower: unpaid taxes after their due date mean no.
      if (t.lenderType === 'BANK' && players.restrictions(players.get(player.id)).length) throw new AppError('RESTRICTED');
      const plan = installmentsOf(t, amount);
      const id = newId('loan');
      const now = clock.now();
      const lender = localize(t.lender, player.locale);
      db.transaction(() => {
        repo.insert(id, player.id, `${t.id}${OFFER_SEPARATOR}${amount}`, t.lenderType, amount, 'ACTIVE', clock.iso(now));
        plan.list.forEach((a, i) => repo.addInstallment(id, i, clock.iso(now + hours((i + 1) * t.paymentEveryDays * L.dayLengthHours)), a));
        ledger.apply(player.id, { amount, reasonCode: 'LOAN_DISBURSED', description: ctx.describe('LOAN_DISBURSED', player.locale, { lender }) });
      })();
      const values = {
        amount, installment: plan.each, totalRepay: plan.total, termDays: t.termDays, aprPercent: percent(t.apr),
        every: fill(localize(texts.loans.every, player.locale), { days: t.paymentEveryDays }),
      };
      const outcome = outcomes.present(content.lessons.loanTaken[t.lenderType], player.locale, { coinsDelta: amount }, values);
      return { loan: view(repo.get(id, player.id)), outcome };
    },

    list: (player) => repo.list(player.id).map(view),

    repay(player, id, amount) {
      const row = repo.get(id, player.id);
      if (!row) throw new AppError('NOT_FOUND', `loan ${id}`);
      const loan = view(row);
      if (loan.status === 'PAID') throw new AppError('CONFLICT', 'loan paid');
      const next = repo.schedule(id).find((i) => !i.paid_at);
      const pay = amount ?? left(next);
      if (pay > loan.remaining) throw new AppError('VALIDATION', 'more than remaining');
      db.transaction(() => payOff(row, pay, player.locale))();
      const after = view(repo.get(id, player.id));
      const outcome = outcomes.lesson('loanRepaid', player.locale, { coinsDelta: -pay }, { amount: pay, remaining: after.remaining });
      return { loan: after, outcome };
    },

    /** Cron: due installments are paid from the wallet when possible, otherwise late with a penalty (once). */
    checkDue() {
      for (const i of repo.due(clock.iso())) {
        const row = { id: i.loan_id, player_id: i.player_id, offer_id: repo.get(i.loan_id, i.player_id).offer_id };
        const { locale, coins } = players.get(i.player_id);
        const due = left(i);
        if (coins >= due) {
          db.transaction(() => payOff(row, due, locale))();
          note(i.player_id, 'loanPaid', { amount: due });
        } else if (!i.late_at) {
          const fee = roundCoins(due * L.lateFeeRate[i.lender_type]);
          db.transaction(() => {
            repo.late(i.loan_id, i.idx, fee, clock.iso());
            repo.setStatus(i.loan_id, 'LATE');
          })();
          note(i.player_id, 'loanDue', { amount: due + fee, fee });
        }
      }
    },
  };
}
