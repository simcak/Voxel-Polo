// Loans (offers for an amount, schedules, late payments), taxes (the tax return, due dates, late fees and the
// restrictions for unpaid taxes) and the simulated crypto market.
import { CONFIG } from '../../../config.js';
import { EVENTS } from '../../../../shared/src/events.js';
import { LATE_FEE_RATE, TAX_RATES } from '../../../../shared/src/constants.js';
import { formatNumber, formatPercent } from '../../../core/format.js';
import { MockError } from '../server.js';
import { FIXTURES as F } from '../fixtures.js';

const M = CONFIG.mock;
const DAY_HOURS = 24;
const L = () => F.lessons;

// ── Loans ────────────────────────────────────────────────────────────────────

/** An offer of a lender for `amount`: the total to repay, the number of payments and one payment. */
export function loanOffer(server, fixture, amount) {
  const total = Math.round(amount * (1 + fixture.interestRate * (fixture.termDays / 365))) + fixture.fees;
  const count = Math.max(1, Math.ceil(fixture.termDays / fixture.paymentEveryDays));
  return {
    id: `${fixture.id}:${amount}`,
    lenderType: fixture.lenderType,
    amount,
    interestRate: fixture.interestRate,
    apr: fixture.apr,
    fees: fixture.fees,
    termDays: fixture.termDays,
    installment: Math.ceil(total / count),
    risks: fixture.risks.map((r) => server.loc(r)),
    pros: fixture.pros.map((p) => server.loc(p)),
    total,
    count,
  };
}

const loanOut = (loan) => ({
  id: loan.id, offerId: loan.offerId, principal: loan.principal, remaining: loan.remaining, status: loan.status,
  nextDueAt: loan.schedule.find((p) => !p.paid)?.dueAt ?? loan.schedule.at(-1).dueAt,
  schedule: loan.schedule.map((p) => ({ dueAt: p.dueAt, amount: p.amount })),
});

// ── Taxes ────────────────────────────────────────────────────────────────────

function taxesOut(server) {
  const t = server.state.taxes;
  const locale = server.locale;
  const breakdown = [];
  if (t.taxDebt) breakdown.push({ label: server.loc(server.both('taxIncome', { rate: formatPercent(TAX_RATES.INCOME, locale, 0) })), amount: t.taxDebt });
  if (t.lateFee) breakdown.push({ label: server.loc(server.both('taxLateFee', { rate: formatPercent(LATE_FEE_RATE, locale, 0) })), amount: t.lateFee });
  if (t.taxableIncome) breakdown.push({ label: server.loc(server.both('taxUnfiled')), amount: t.taxableIncome });
  const out = { taxDebt: t.taxDebt, lateFee: t.lateFee, isOverdue: t.overdue, breakdown };
  if (t.dueAt) out.dueAt = server.iso(t.dueAt);
  return out;
}

/** Income without tax withheld (sales, businesses): it waits for the tax return. */
export function addTaxableIncome(server, amount) {
  const t = server.state.taxes;
  t.taxableIncome += amount;
  t.returnDueAt ??= server.now() + server.hours(M.taxes.filingHours);
}

/** The tax of the declared income becomes a debt due in `dueHours`. */
function assess(server) {
  const t = server.state.taxes;
  const income = t.taxableIncome;
  const tax = Math.round(income * TAX_RATES.INCOME);
  t.taxDebt += tax;
  t.taxableIncome = 0;
  t.returnDueAt = null;
  if (t.taxDebt && !t.dueAt) t.dueAt = server.now() + server.hours(M.taxes.dueHours);
  t.warned = false;
  return { income, tax };
}

function setOverdue(server, overdue) {
  const t = server.state.taxes;
  if (t.overdue === overdue) return;
  t.overdue = overdue;
  server.emit(EVENTS.RESTRICTIONS_UPDATED, { restrictions: server.restrictions() });
  server.pushWallet();
}

/** DevPanel: a tax debt, due later or already overdue. */
export function setTaxDebt(server, amount, overdue) {
  const t = server.state.taxes;
  t.taxDebt = amount;
  t.lateFee = 0;
  t.warned = false;
  t.dueAt = overdue ? server.now() - 1 : server.now() + server.hours(M.taxes.dueHours);
  if (!overdue) setOverdue(server, false);
  server.tick();
}

// ── Crypto ───────────────────────────────────────────────────────────────────

const assetFixture = (id) => F.crypto.assets.find((a) => a.id === id);

/** A normally distributed number (Box–Muller) for the random walk of the prices. */
const gaussian = (random) => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());

function cryptoOut(server) {
  const st = server.state;
  return {
    assets: F.crypto.assets.map((a) => ({
      id: a.id, symbol: a.symbol, price: st.crypto[a.id].price,
      history: st.crypto[a.id].history.map((h) => ({ t: server.iso(h.t), price: h.price })),
    })),
    holdings: Object.entries(st.holdings).filter(([, h]) => h.qty > 0).map(([assetId, h]) => ({ assetId, qty: h.qty, avgPrice: h.avgPrice })),
  };
}

const roundPrice = (p) => Math.round(p * 100) / 100;
const roundQty = (q) => Math.round(q * 1e4) / 1e4;

export function install(server) {
  // ── Loans ──
  server.route('loanOffers', ({ query }) => {
    const amount = Math.round(Number(query.amount));
    if (!Number.isFinite(amount) || amount < M.loans.min || amount > M.loans.max) throw new MockError('VALIDATION', 'amount');
    return F.loanOffers.map((o) => {
      const { total, count, ...offer } = loanOffer(server, o, amount);
      return offer;
    });
  });

  server.route('takeLoan', ({ body }) => {
    const [fixtureId, amountText] = String(body.offerId ?? '').split(':');
    const fixture = F.loanOffers.find((o) => o.id === fixtureId);
    const amount = Number(amountText);
    if (!fixture || !(amount >= M.loans.min && amount <= M.loans.max)) throw new MockError('NOT_FOUND', body.offerId);
    const offer = loanOffer(server, fixture, amount);
    const every = server.hours(fixture.paymentEveryDays * DAY_HOURS);
    const schedule = Array.from({ length: offer.count }, (_, i) => ({
      dueAt: server.iso(server.now() + every * (i + 1)),
      amount: i < offer.count - 1 ? offer.installment : offer.total - offer.installment * (offer.count - 1),
      paid: false,
      late: false,
    }));
    const loan = { id: server.id('loan'), offerId: offer.id, lenderType: fixture.lenderType, lender: fixture.lender, principal: amount, remaining: offer.total, status: 'ACTIVE', schedule };
    server.state.loans.push(loan);
    const vars = {
      amount: formatNumber(amount, server.locale), totalRepay: formatNumber(offer.total, server.locale), installment: formatNumber(offer.installment, server.locale),
      every: fixture.paymentEveryDays, termDays: fixture.termDays, aprPercent: formatNumber(fixture.apr * 100, server.locale, 1),
    };
    const template = L().loanTaken[fixture.lenderType];
    server.book({ amount, type: 'LOAN', reasonCode: template.reasonCode, description: server.both('txLoan', { lender: fixture.lender }) });
    return { loan: loanOut(loan), outcome: server.outcome(template, vars, { coinsDelta: amount }) };
  });

  server.route('loans', () => server.state.loans.map(loanOut));

  server.route('repayLoan', ({ params, body }) => {
    const loan = server.state.loans.find((l) => l.id === params.id);
    if (!loan) throw new MockError('NOT_FOUND', params.id);
    if (loan.status === 'PAID') throw new MockError('CONFLICT', 'paid');
    const next = loan.schedule.find((p) => !p.paid);
    const amount = Math.min(loan.remaining, Math.round(body.amount ?? next.amount));
    if (!(amount > 0)) throw new MockError('VALIDATION', 'amount');
    server.book({ amount: -amount, type: 'LOAN', reasonCode: 'LOAN_REPAYMENT', description: server.both('txRepay', { lender: loan.lender }) });
    loan.remaining -= amount;
    let left = amount;
    for (const p of loan.schedule) {
      if (p.paid || left <= 0) continue;
      const part = Math.min(left, p.amount);
      p.amount -= part;
      left -= part;
      if (p.amount === 0) p.paid = true;
    }
    loan.status = loan.remaining <= 0 ? 'PAID' : loan.schedule.some((p) => !p.paid && p.late) ? 'LATE' : 'ACTIVE';
    const vars = { amount: formatNumber(amount, server.locale), remaining: formatNumber(loan.remaining, server.locale) };
    return { loan: loanOut(loan), outcome: server.outcome(L().loanRepaid, vars, { coinsDelta: -amount }) };
  });

  // ── Taxes ──
  server.route('taxes', () => taxesOut(server));

  server.route('taxReturn', () => {
    const { income, tax } = assess(server);
    const t = server.state.taxes;
    const vars = {
      income: formatNumber(income, server.locale), tax: formatNumber(tax, server.locale), taxDebt: formatNumber(t.taxDebt + t.lateFee, server.locale),
      dueDate: t.dueAt ? new Date(t.dueAt).toLocaleString(server.locale) : '–',
    };
    server.pushWallet();
    return { taxes: taxesOut(server), outcome: server.outcome(L().taxReturn, vars) };
  });

  server.route('payTaxes', () => {
    const t = server.state.taxes;
    const { taxDebt, lateFee } = t;
    if (!taxDebt && !lateFee) throw new MockError('CONFLICT', 'nothing to pay');
    server.afford(taxDebt + lateFee);
    if (taxDebt) server.book({ amount: -taxDebt, type: 'TAX', reasonCode: 'TAX_PAYMENT', description: server.both('txTax') });
    if (lateFee) server.book({ amount: -lateFee, type: 'PENALTY', reasonCode: 'LATE_FEE', description: server.both('txLateFee') });
    Object.assign(t, { taxDebt: 0, lateFee: 0, dueAt: null, warned: false });
    setOverdue(server, false);
    const vars = { taxDebt: formatNumber(taxDebt, server.locale), lateFee: formatNumber(lateFee, server.locale) };
    return { taxes: taxesOut(server), outcome: server.outcome(L().taxPaid, vars, { coinsDelta: -(taxDebt + lateFee) }) };
  });

  // ── Crypto ──
  server.route('cryptoAssets', () => cryptoOut(server));

  server.route('cryptoTrade', ({ body }) => {
    const fixture = assetFixture(body.assetId);
    if (!fixture) throw new MockError('NOT_FOUND', body.assetId);
    const qty = roundQty(Number(body.qty));
    if (!(qty > 0)) throw new MockError('VALIDATION', 'qty');
    const st = server.state;
    const price = st.crypto[fixture.id].price;
    const amount = Math.round(qty * price);
    const fee = Math.max(M.crypto.minFee, Math.round(amount * F.crypto.tradeFeeRate));
    const holding = (st.holdings[fixture.id] ??= { qty: 0, avgPrice: 0 });
    const locale = server.locale;
    const vars = { qty: formatNumber(qty, locale, 4), symbol: fixture.symbol, amount: formatNumber(amount, locale), fee: formatNumber(fee, locale) };
    let tx;
    let outcome;
    if (body.side === 'BUY') {
      server.afford(amount + fee);
      tx = server.book({ amount: -amount, type: 'INVESTMENT', reasonCode: 'CRYPTO_BUY', description: server.both('txCryptoBuy', vars) });
      server.book({ amount: -fee, type: 'FEE', reasonCode: 'CRYPTO_FEE', description: server.both('txCryptoFee', vars) });
      holding.avgPrice = roundPrice((holding.qty * holding.avgPrice + qty * price) / (holding.qty + qty));
      holding.qty = roundQty(holding.qty + qty);
      outcome = server.outcome(L().cryptoBuy, vars, { coinsDelta: -(amount + fee) });
    } else if (body.side === 'SELL') {
      if (qty > holding.qty) throw new MockError('VALIDATION', 'qty');
      const cost = Math.round(qty * holding.avgPrice);
      const profit = amount - fee - cost;
      tx = server.book({ amount, type: 'INVESTMENT', reasonCode: 'CRYPTO_SELL', description: server.both('txCryptoSell', vars) });
      server.book({ amount: -fee, type: 'FEE', reasonCode: 'CRYPTO_FEE', description: server.both('txCryptoFee', vars) });
      holding.qty = roundQty(holding.qty - qty);
      const history = st.crypto[fixture.id].history;
      const dayAgo = history.find((h) => h.t >= server.now() - server.hours(DAY_HOURS)) ?? history[0];
      const sellVars = {
        ...vars,
        result: server.both(profit >= 0 ? 'cryptoGained' : 'cryptoLost'),
        profit: formatNumber(Math.abs(profit), locale),
        change: formatPercent((price - dayAgo.price) / dayAgo.price, locale),
        twoFees: formatNumber(fee * 2, locale),
      };
      const template = {
        ...L().cryptoSell,
        verdict: profit > 0 ? 'GOOD' : profit < 0 ? 'BAD' : 'NEUTRAL',
        alternativePaths: [
          { choiceLabel: server.both('altHold'), outcomeSummary: server.both('altHoldSummary', sellVars), coinsDelta: 0 },
          { choiceLabel: server.both('altFlip'), outcomeSummary: server.both('altFlipSummary', sellVars), coinsDelta: -fee * 2 },
        ],
      };
      outcome = server.outcome(template, sellVars, { coinsDelta: amount - fee });
    } else {
      throw new MockError('VALIDATION', 'side');
    }
    return { holding: { assetId: fixture.id, qty: holding.qty, avgPrice: holding.avgPrice }, transaction: server.txOut(tx), outcome };
  });

  // ── Time passing ──
  server.onTick((now) => {
    const st = server.state;
    const t = st.taxes;
    if (t.returnDueAt && now > t.returnDueAt) {
      assess(server); // nothing filed in time: the tax office assesses the income itself
      server.notify('TAX', 'noteAssessedTitle', 'noteAssessedBody');
    }
    if (t.taxDebt && t.dueAt && !t.overdue) {
      if (now > t.dueAt) {
        t.lateFee = Math.round(t.taxDebt * LATE_FEE_RATE);
        setOverdue(server, true);
        server.notify('TAX', 'noteOverdueTitle', 'noteOverdueBody');
      } else if (!t.warned && t.dueAt - now < server.hours(M.taxes.warnHours)) {
        t.warned = true;
        server.notify('TAX', 'noteDueTitle', 'noteDueBody');
      }
    }
    for (const loan of st.loans) {
      if (loan.status === 'PAID') continue;
      for (const p of loan.schedule) {
        if (p.paid || p.late || Date.parse(p.dueAt) > now) continue;
        p.late = true;
        loan.status = 'LATE';
        const fee = Math.max(1, Math.round(p.amount * LATE_FEE_RATE));
        p.amount += fee;
        loan.remaining += fee;
        server.notify('WARNING', 'noteLoanLateTitle', 'noteLoanLateBody', { fee: formatNumber(fee, server.locale) });
      }
    }
    if (now - (st.cryptoAt ?? 0) > M.crypto.step * 1000) {
      st.cryptoAt = now;
      for (const a of F.crypto.assets) {
        const c = st.crypto[a.id];
        c.price = Math.max(M.crypto.floor, roundPrice(c.price * Math.exp(a.drift + a.volatility * gaussian(server.random))));
        c.history.push({ t: now, price: c.price });
        if (c.history.length > M.crypto.history) c.history.shift();
      }
    }
  });
}
