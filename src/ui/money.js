import { CONFIG } from '../config.js';
import { formatCountdown, formatNumber, formatSigned } from '../core/format.js';
import { pixelIcon } from './icons.js';
import { el, fmt } from './text.js';

const locale = () => CONFIG.locale.current;

/** 1 234 coins as the server sent them (the client never computes coins). */
export const coins = (n) => formatNumber(n, locale());

/** A change of coins: its sign and colour (never colour alone: the sign and the word say it too). */
export function delta(n, extra = '') {
  return el('span', { class: `delta delta--${n > 0 ? 'up' : n < 0 ? 'down' : 'zero'} ${extra}` }, formatSigned(n, locale()));
}

/** "gross 300 · tax 45 · net 255" of taxed income, or null. */
export function taxLine(item) {
  if (item.grossAmount === undefined || item.grossAmount === null) return null;
  const W = CONFIG.ui.wallet;
  return el('small', { class: 'taxline' }, [fmt(W.gross, { gross: coins(item.grossAmount) }), fmt(W.tax, { tax: coins(item.taxAmount) }), fmt(W.net, { net: coins(item.netAmount) })].join(' · '));
}

/** A pixel icon as a span (decorative). */
export function icon(name, size = 20) {
  const span = el('span', { class: 'icon', 'aria-hidden': 'true' });
  span.innerHTML = pixelIcon(name, size);
  return span;
}

/** An ISO time as a short local time (and the date when not today). */
export function when(iso) {
  const d = new Date(iso);
  const today = new Date().toDateString() === d.toDateString();
  return d.toLocaleString(locale(), today ? { hour: '2-digit', minute: '2-digit' } : { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });
}

/** A live countdown to an ISO time (kept running by refreshCountdowns). */
export const countdown = (iso) => el('time', { class: 'countdown', datetime: iso, 'data-ends': iso }, formatCountdown(Date.parse(iso) - Date.now()));

/** Updates every countdown inside `root` (called each frame for what is open). */
export function refreshCountdowns(root) {
  for (const node of root.querySelectorAll('[data-ends]')) {
    const text = formatCountdown(Date.parse(node.dataset.ends) - Date.now());
    if (node.textContent !== text) node.textContent = text;
  }
}
