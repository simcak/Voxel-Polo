import { CONFIG } from '../config.js';
import { formatNumber } from '../core/format.js';
import { el, fmt } from './text.js';

const C = () => CONFIG.cryptoChart;
const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

/**
 * The price of one crypto asset over time (a single line: the title names it, no legend), with your average buy
 * price as a dashed reference line, recessive axes, a crosshair and tooltip on hover, and the prices as a table for
 * whoever cannot see the line. Colours come from the reading theme, so dark mode has its own.
 */
export class CryptoChart {
  constructor() {
    this.canvas = el('canvas', { class: 'cryptochart__canvas', role: 'img' });
    this.tip = el('div', { class: 'fullmap__tip', hidden: '' });
    this.table = el('details', { class: 'cryptochart__table' });
    this.node = el('figure', { class: 'cryptochart' }, el('div', { class: 'cryptochart__plot' }, this.canvas, this.tip), this.table);
    this.points = [];
    this.canvas.addEventListener('pointermove', (e) => this.hover(e));
    this.canvas.addEventListener('pointerleave', () => {
      this.hoverAt = null;
      this.tip.hidden = true;
      this.draw();
    });
  }

  /** asset: CryptoAsset; avg: your average buy price (or null). */
  set(asset, avg) {
    this.asset = asset;
    this.avg = avg;
    const locale = CONFIG.locale.current;
    const T = CONFIG.ui.crypto;
    this.canvas.setAttribute('aria-label', fmt(T.chart, { symbol: asset.symbol }));
    this.table.replaceChildren(el('summary', {}, T.table), el('table', { class: 'sumtable' }, el('tbody', {},
      ...asset.history.slice(-C().table).reverse().map((h) => el('tr', {}, el('th', {}, new Date(h.t).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })), el('td', {}, formatNumber(h.price, locale, 2)))))));
    this.draw();
  }

  draw() {
    const { canvas, asset } = this;
    if (!asset) return;
    const width = Math.max(1, canvas.parentElement?.clientWidth || 300);
    const height = C().height;
    canvas.width = width;
    canvas.height = height;
    const g = canvas.getContext('2d');
    const [top, right, bottom, left] = C().pad;
    const prices = asset.history.map((h) => h.price);
    const lo = Math.min(...prices, this.avg ?? Infinity);
    const hi = Math.max(...prices, this.avg ?? -Infinity);
    const span = hi - lo || 1;
    const x = (i) => left + (i / Math.max(1, prices.length - 1)) * (width - left - right);
    const y = (p) => top + (1 - (p - lo) / span) * (height - top - bottom);
    const ink = css('--ui-text');
    const soft = css('--ui-text-soft');
    const locale = CONFIG.locale.current;
    g.clearRect(0, 0, width, height);
    g.font = `${CONFIG.ui.fontSize.small}px ${CONFIG.ui.fontRead}`;
    // Recessive axis: the lowest and highest price, the baseline.
    g.fillStyle = soft;
    g.textAlign = 'right';
    g.textBaseline = 'middle';
    g.fillText(formatNumber(hi, locale, 2), left - 6, y(hi));
    g.fillText(formatNumber(lo, locale, 2), left - 6, y(lo));
    g.strokeStyle = css('--ui-surface-alt');
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(left, height - bottom);
    g.lineTo(width - right, height - bottom);
    g.stroke();
    // Your average buy price.
    if (this.avg) {
      g.setLineDash(C().dash);
      g.strokeStyle = soft;
      g.beginPath();
      g.moveTo(left, y(this.avg));
      g.lineTo(width - right, y(this.avg));
      g.stroke();
      g.setLineDash([]);
      g.textAlign = 'left';
      g.textBaseline = 'bottom';
      g.fillText(CONFIG.ui.crypto.avg, left + 4, y(this.avg) - 2);
    }
    // The price.
    g.strokeStyle = css('--ui-link');
    g.lineWidth = C().line;
    g.lineJoin = 'round';
    g.beginPath();
    prices.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](x(i), y(p)));
    g.stroke();
    const at = this.hoverAt ?? prices.length - 1;
    g.fillStyle = css('--ui-link');
    g.beginPath();
    g.arc(x(at), y(prices[at]), C().marker, 0, Math.PI * 2);
    g.fill();
    if (this.hoverAt !== null && this.hoverAt !== undefined) {
      g.strokeStyle = ink;
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(x(at), top);
      g.lineTo(x(at), height - bottom);
      g.stroke();
    }
    this.points = prices.map((p, i) => ({ x: x(i), y: y(p), i }));
  }

  hover(e) {
    if (!this.points.length) return;
    const rect = this.canvas.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const nearest = this.points.reduce((a, b) => (Math.abs(b.x - px) < Math.abs(a.x - px) ? b : a));
    this.hoverAt = nearest.i;
    const h = this.asset.history[nearest.i];
    const locale = CONFIG.locale.current;
    this.tip.hidden = false;
    this.tip.textContent = fmt(CONFIG.ui.crypto.hover, { price: formatNumber(h.price, locale, 2), time: new Date(h.t).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' }) });
    this.tip.style.transform = `translate(${Math.min(nearest.x, rect.width - 120)}px, ${Math.max(0, nearest.y - 34)}px)`;
    this.draw();
  }
}
