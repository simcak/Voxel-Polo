import { CONFIG } from '../config.js';
import { formatPercent } from '../core/format.js';
import { coins, icon, when } from './money.js';
import { el, fmt } from './text.js';

const L = () => CONFIG.ui.loans;
const pct = (fraction) => formatPercent(fraction, CONFIG.locale.current);

/** A "take" button that asks once more before borrowing. */
function takeButton(offer, online, after) {
  const T = L();
  const box = el('div', { class: 'loan__take' });
  const ask = () => {
    const yes = el('button', { type: 'button', class: 'ubtn ubtn--primary' }, T.yes);
    const no = el('button', { type: 'button', class: 'ubtn ubtn--ghost' }, T.no);
    yes.addEventListener('click', async () => {
      yes.disabled = true;
      const result = await online.attempt(online.api.takeLoan({ offerId: offer.id }));
      if (result) await online.showOutcome(result.outcome);
      reset();
      if (result) after?.();
    });
    no.addEventListener('click', () => reset());
    box.replaceChildren(el('p', { role: 'status' }, fmt(T.confirm, { amount: coins(offer.amount), lender: T.lenders[offer.lenderType] })), el('div', { class: 'quest__actions' }, yes, no));
    yes.focus();
  };
  const reset = () => {
    const b = el('button', { type: 'button', class: 'ubtn' }, T.take);
    b.addEventListener('click', ask);
    box.replaceChildren(b);
  };
  reset();
  return box;
}

/**
 * Loan offers side by side: interest, APR (RPSN), fees, one payment, the term, pros and risks, as the server computed
 * them for the amount. A table where there is room (the bank), cards in the phone. The lowest APR is marked.
 */
export function loanTable(offers, online, { compact = false, after } = {}) {
  const T = L();
  const best = Math.min(...offers.map((o) => o.apr));
  const list = (items) => el('ul', { class: 'loan__list' }, ...items.map((t) => el('li', {}, t)));
  if (compact) {
    return el('ul', { class: 'cards' }, ...offers.map((o) => el('li', { class: `card loan ${o.apr === best ? 'is-best' : ''}` },
      el('div', { class: 'card__head' }, el('strong', {}, T.lenders[o.lenderType]), o.apr === best ? el('span', { class: 'chip-label' }, T.lowestApr) : null),
      el('table', { class: 'sumtable' }, el('tbody', {},
        el('tr', {}, el('th', {}, T.apr), el('td', {}, pct(o.apr))),
        el('tr', {}, el('th', {}, T.interest), el('td', {}, pct(o.interestRate))),
        el('tr', {}, el('th', {}, T.fees), el('td', {}, coins(o.fees))),
        el('tr', {}, el('th', {}, T.installment), el('td', {}, coins(o.installment))),
        el('tr', {}, el('th', {}, T.term), el('td', {}, fmt(T.days, { n: o.termDays }))))),
      el('div', { class: 'loan__pros' }, icon('good', 14), el('strong', {}, T.pros), list(o.pros)),
      el('div', { class: 'loan__risks' }, icon('warning', 14), el('strong', {}, T.risks), list(o.risks)),
      takeButton(o, online, after))));
  }
  const row = (label, cell) => el('tr', {}, el('th', { scope: 'row' }, label), ...offers.map((o) => el('td', { class: o.apr === best ? 'is-best' : '' }, cell(o))));
  return el('div', { class: 'loantable__wrap' }, el('table', { class: 'loantable' },
    el('thead', {}, el('tr', {}, el('td', {}), ...offers.map((o) => el('th', { scope: 'col', class: o.apr === best ? 'is-best' : '' },
      T.lenders[o.lenderType], o.apr === best ? el('small', { class: 'chip-label' }, T.lowestApr) : null)))),
    el('tbody', {},
      row(T.apr, (o) => el('strong', {}, pct(o.apr))),
      row(T.interest, (o) => pct(o.interestRate)),
      row(T.fees, (o) => coins(o.fees)),
      row(T.installment, (o) => coins(o.installment)),
      row(T.term, (o) => fmt(T.days, { n: o.termDays })),
      row(T.pros, (o) => list(o.pros)),
      row(T.risks, (o) => list(o.risks)),
      row('', (o) => takeButton(o, online, after)))));
}

/** The amount field and the offers for it. */
export function loanOffers(online, { compact, after } = {}) {
  const T = L();
  const E = CONFIG.economyUi;
  const input = el('input', { type: 'number', class: 'field__input', min: String(E.loanStep), step: String(E.loanStep), value: String(E.loanAmount), id: 'loan-amount' });
  const go = el('button', { type: 'submit', class: 'ubtn ubtn--primary' }, T.compare);
  const out = el('div', { class: 'loan__offers' });
  const form = el('form', { class: 'loan__form' }, el('label', { class: 'field__label', for: 'loan-amount' }, T.amount), el('div', { class: 'chat__row' }, input, go));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const offers = await online.attempt(online.api.loanOffers({ amount: Math.round(Number(input.value)) }));
    if (offers) out.replaceChildren(el('p', { class: 'note note--info' }, T.explainApr), loanTable(offers, online, { compact, after }));
  });
  return el('div', { class: 'loan__compare' }, form, out);
}

/** My loans: what is left, the next payment and the schedule; pay the next one. */
export function myLoans(loans, online, after) {
  const T = L();
  if (!loans.length) return el('p', {}, T.none);
  return el('ul', { class: 'cards' }, ...loans.map((loan) => {
    const pay = el('button', { type: 'button', class: 'ubtn ubtn--primary' }, T.repay);
    pay.disabled = loan.status === 'PAID';
    pay.addEventListener('click', async () => {
      const result = await online.attempt(online.api.repayLoan({ id: loan.id }));
      if (result) {
        await online.showOutcome(result.outcome);
        after?.();
      }
    });
    return el('li', { class: `card loan loan--${loan.status.toLowerCase()}` },
      el('div', { class: 'card__head' }, el('strong', {}, coins(loan.principal)), el('span', { class: 'chip-label' }, T.status[loan.status])),
      el('table', { class: 'sumtable' }, el('tbody', {},
        el('tr', {}, el('th', {}, T.remaining), el('td', {}, coins(loan.remaining))),
        el('tr', {}, el('th', {}, T.nextDue), el('td', {}, when(loan.nextDueAt))))),
      el('details', {}, el('summary', {}, T.schedule), el('table', { class: 'sumtable' }, el('tbody', {},
        ...loan.schedule.map((p) => el('tr', {}, el('th', {}, when(p.dueAt)), el('td', {}, coins(p.amount))))))),
      pay);
  }));
}
