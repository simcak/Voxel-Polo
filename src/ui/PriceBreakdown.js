import { CONFIG } from '../config.js';
import { formatBreakdown } from '../core/format.js';
import { el, fmt } from './text.js';

/** Price + VAT + fees = total, as the server priced it (PriceBreakdown); the client adds nothing up itself. */
export function priceBreakdown(price) {
  const T = CONFIG.ui.market.price;
  const b = formatBreakdown(price, CONFIG.locale.current);
  return el('table', { class: 'sumtable pricebreak' }, el('tbody', {},
    el('tr', {}, el('th', {}, T.base), el('td', {}, b.base)),
    el('tr', {}, el('th', {}, fmt(T.vat, { rate: b.vatRate })), el('td', {}, `+ ${b.vat}`)),
    el('tr', {}, el('th', {}, T.fees), el('td', {}, `+ ${b.fees}`)),
    el('tr', { class: 'is-total' }, el('th', {}, T.total), el('td', {}, b.total))));
}
