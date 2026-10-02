import { CONFIG } from '../../config.js';
import { coins, icon, when } from '../money.js';
import { el, fmt } from '../text.js';

/**
 * Wallet → Taxes: what is owed and by when, the late fee and the restrictions of an overdue tax, income not filed
 * yet; file the tax return, pay. The server computes every number.
 */
export function taxesTab(body, phone) {
  const T = CONFIG.ui.taxes;
  const online = phone.game.online;
  body.append(el('p', {}, CONFIG.ui.phone.loading));
  online.attempt(online.api.taxes()).then((taxes) => {
    if (!taxes || !body.isConnected) return;
    const rows = taxes.breakdown.map((b) => el('tr', {}, el('th', {}, b.label), el('td', {}, coins(b.amount))));
    const owed = taxes.taxDebt + taxes.lateFee;
    const status = taxes.isOverdue
      ? el('div', { class: 'note note--bad', role: 'status' }, icon('lock', 16), T.overdue)
      : taxes.dueAt ? el('div', { class: 'note note--warning' }, icon('tax', 16), fmt(T.due, { date: when(taxes.dueAt) }))
        : el('div', { class: 'note note--good' }, icon('good', 16), T.clear);
    const file = el('button', { type: 'button', class: 'ubtn' }, T.file);
    const pay = el('button', { type: 'button', class: 'ubtn ubtn--primary' }, fmt(T.pay, { n: coins(owed) }));
    pay.disabled = !owed;
    file.addEventListener('click', async () => {
      const result = await online.attempt(online.api.taxReturn());
      if (result) online.showOutcome(result.outcome);
    });
    pay.addEventListener('click', async () => {
      const result = await online.attempt(online.api.payTaxes());
      if (result) online.showOutcome(result.outcome);
    });
    body.replaceChildren(status,
      rows.length ? el('table', { class: 'sumtable' }, el('tbody', {}, ...rows)) : el('p', {}, T.nothing),
      el('p', { class: 'field__hint' }, T.explain),
      el('div', { class: 'sheet__actions' }, file, pay));
  });
}
