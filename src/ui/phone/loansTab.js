import { CONFIG } from '../../config.js';
import { loanOffers, myLoans } from '../LoanTable.js';
import { el } from '../text.js';

/** Wallet → Loans: my loans with their schedules, and offers compared for an amount. */
export function loansTab(body, phone) {
  const online = phone.game.online;
  const T = CONFIG.ui.loans;
  const mine = el('section', {}, el('p', {}, CONFIG.ui.phone.loading));
  const load = async () => {
    const loans = await online.attempt(online.api.loans());
    if (loans && mine.isConnected) mine.replaceChildren(el('h3', { class: 'sheet__subtitle' }, T.mine), myLoans(loans, online, load));
  };
  body.append(mine, el('section', {}, el('h3', { class: 'sheet__subtitle' }, T.compare), loanOffers(online, { compact: true, after: load })));
  load();
}
