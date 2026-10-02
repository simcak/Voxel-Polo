import { CONFIG } from '../../config.js';
import { coins, delta, icon, taxLine, when } from '../money.js';
import { el, fmt } from '../text.js';

const W = () => CONFIG.ui.wallet;

/** The game card: a made-up number that looks nothing like a real card (SKY-…, fails Luhn). */
function gameCard(card) {
  const T = W();
  return el('figure', { class: 'gamecard' },
    el('div', { class: 'gamecard__chip', 'aria-hidden': 'true' }),
    el('div', { class: 'gamecard__number' }, card.number),
    el('div', { class: 'gamecard__row' }, el('span', {}, `${T.holder}: ${card.holder}`), el('span', {}, `${T.expires}: ${card.expires}`)),
    el('figcaption', { class: 'gamecard__note' }, icon('lock', 16), T.cardNote));
}

/** One line of the ledger with its reason explained on demand. */
function transaction(tx) {
  const reason = W().reasons[tx.reasonCode];
  const row = el('li', { class: 'ledger__row' },
    el('div', { class: 'ledger__main' }, el('span', { class: 'ledger__desc' }, tx.description), delta(tx.amount)),
    el('div', { class: 'ledger__meta' }, el('time', { datetime: tx.createdAt }, when(tx.createdAt)), taxLine(tx)));
  if (reason) row.append(el('details', { class: 'ledger__why' }, el('summary', {}, W().why), el('p', {}, reason)));
  return row;
}

/**
 * Wallet: the balance, the game card, the restrictions of unpaid taxes and the tabs: history (every change of coins
 * with its reason), taxes and loans (their own tab renderers, see `tabs`).
 */
export function walletApp(tabs) {
  let view = null;
  let phone = null;
  let tab = 'history';
  const render = () => {
    const T = W();
    const online = phone.game.online;
    const { wallet, transactions } = online.stores.wallet.get();
    if (!wallet) {
      view.replaceChildren(el('p', {}, CONFIG.ui.phone.loading));
      return;
    }
    const top = [el('div', { class: 'wallet__balance' }, el('span', {}, CONFIG.ui.phone.balance), el('strong', {}, icon('coin', 24), coins(wallet.coins)))];
    if (wallet.restrictions.length) {
      const go = el('button', { type: 'button', class: 'ubtn ubtn--small' }, T.payNow);
      go.addEventListener('click', () => select('taxes'));
      top.push(el('div', { class: 'note note--bad', role: 'status' }, icon('lock', 16), el('span', {}, T.restricted), go));
    } else if (wallet.taxDebt) {
      top.push(el('div', { class: 'note note--warning' }, icon('tax', 16), fmt(T.debt, { n: coins(wallet.taxDebt) })));
    }
    const tabBar = el('div', { class: 'segmented', role: 'tablist' }, ...Object.entries(T.tabs).map(([id, label]) => {
      const b = el('button', { type: 'button', class: 'segmented__item', role: 'tab', 'aria-selected': String(id === tab), 'aria-pressed': String(id === tab) }, label);
      b.addEventListener('click', () => select(id));
      return b;
    }));
    const body = el('div', { class: 'wallet__tab', role: 'tabpanel' });
    if (tab === 'history') {
      body.append(el('ul', { class: 'ledger' }, ...transactions.slice(0, CONFIG.economyUi.ledger).map(transaction)));
      body.append(gameCard(wallet.gameCard));
    } else {
      tabs[tab]?.(body, phone);
    }
    view.replaceChildren(...top, tabBar, body);
  };
  const select = (id) => {
    tab = id;
    render();
    view.querySelector('[aria-selected="true"]')?.focus({ preventScroll: true });
  };
  return {
    id: 'wallet',
    icon: 'wallet',
    badge: (game) => (game.online.restrictions.length ? 1 : 0),
    mount(node, p, data) {
      view = node;
      phone = p;
      tab = data?.tab ?? 'history';
      phone.game.online.refreshWallet();
      phone.game.online.refreshTransactions();
      render();
    },
    update: () => render(),
  };
}
