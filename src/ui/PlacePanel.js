import { CONFIG } from '../config.js';
import { focusFirst, trapFocus } from './dom.js';
import { loanOffers, myLoans } from './LoanTable.js';
import { icon } from './money.js';
import { el } from './text.js';

/**
 * A place of the city entered with Enter (the 'shop' panel of the open world): a shop or a workshop, the bank, a
 * building up for auction. Each kind of place has its renderer(body, { poi, game, rerender }).
 */
export class PlacePanel {
  constructor(root, game, renderers) {
    this.game = game;
    this.node = root.querySelector('#place');
    this.renderers = renderers;
    game.registerPanel('shop', this);
  }

  open({ poi, tab }) {
    const kind = PLACE_KIND[poi.kind] ?? 'shop';
    const close = el('button', { type: 'button', class: 'ubtn ubtn--small', 'aria-label': CONFIG.ui.phone.close }, '×');
    close.addEventListener('click', () => this.game.closePanel());
    const body = el('div', { class: 'placepanel__body' });
    const sheet = el('div', { class: `sheet placepanel placepanel--${kind}`, role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'place-title' },
      el('header', { class: 'fullmap__head' }, el('div', { class: 'dialogue__head' }, icon(CONFIG.poi.kinds[poi.kind]?.icon ?? 'shop', 32), el('h2', { class: 'sheet__title', id: 'place-title' }, poi.label)), close),
      body);
    this.node.replaceChildren(sheet);
    this.node.hidden = false;
    this.release = trapFocus(sheet);
    const rerender = () => {
      body.replaceChildren();
      this.renderers[kind]?.(body, { poi, game: this.game, rerender, tab });
      focusFirst(sheet);
    };
    rerender();
  }

  close() {
    this.node.hidden = true;
    this.release?.();
  }
}

// Which renderer a kind of place uses.
const PLACE_KIND = { SHOP: 'shop', CRAFTING: 'shop', BANK: 'bank', AUCTION: 'auction', QUEST: 'challenge' };

/** The bank: what the bank says before you borrow, your loans and the offers compared in a table. */
export function bankPlace(body, { game }) {
  const T = CONFIG.ui.loans;
  const online = game.online;
  const mine = el('section', {});
  const load = async () => {
    const loans = await online.attempt(online.api.loans());
    if (loans && mine.isConnected) mine.replaceChildren(el('h3', { class: 'sheet__subtitle' }, T.mine), myLoans(loans, online, load));
  };
  body.append(el('p', { class: 'sheet__lead' }, CONFIG.ui.bank.intro), mine, el('section', {}, el('h3', { class: 'sheet__subtitle' }, T.compare), loanOffers(online, { after: load })));
  load();
}
