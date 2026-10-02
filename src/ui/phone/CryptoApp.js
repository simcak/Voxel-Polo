import { CONFIG } from '../../config.js';
import { formatNumber, formatPercent } from '../../core/format.js';
import { CryptoChart } from '../CryptoChart.js';
import { el, fmt } from '../text.js';

/**
 * Crypto in the phone: one asset at a time as a chart with your holding and your average buy price, buy or sell an
 * amount. The fee and the result (flipping vs holding) come back in the outcome from the server.
 */
export const cryptoApp = () => {
  let view = null;
  let phone = null;
  let market = null;
  let assetId = null;
  let side = 'BUY';
  let timer = null;
  const chart = new CryptoChart();

  const load = async () => {
    const online = phone.game.online;
    market = await online.attempt(online.api.cryptoAssets());
    if (market && view) render();
  };

  const render = () => {
    const T = CONFIG.ui.crypto;
    const locale = CONFIG.locale.current;
    assetId ??= market.assets[0]?.id;
    const asset = market.assets.find((a) => a.id === assetId);
    const holding = market.holdings.find((h) => h.assetId === assetId);
    const first = asset.history[0]?.price ?? asset.price;
    const tabs = el('div', { class: 'segmented', role: 'tablist' }, ...market.assets.map((a) => {
      const b = el('button', { type: 'button', class: 'segmented__item', role: 'tab', 'aria-selected': String(a.id === assetId), 'aria-pressed': String(a.id === assetId) }, a.symbol);
      b.addEventListener('click', () => {
        assetId = a.id;
        render();
      });
      return b;
    }));
    chart.set(asset, holding?.avgPrice ?? null);
    const sides = el('div', { class: 'segmented', role: 'radiogroup' }, ...['BUY', 'SELL'].map((s) => {
      const b = el('button', { type: 'button', class: 'segmented__item', role: 'radio', 'aria-checked': String(s === side) }, s === 'BUY' ? T.buy : T.sell);
      b.addEventListener('click', () => {
        side = s;
        render();
      });
      return b;
    }));
    const qty = el('input', { type: 'number', class: 'field__input', id: 'crypto-qty', min: String(CONFIG.cryptoChart.qtyStep), step: String(CONFIG.cryptoChart.qtyStep), value: String(CONFIG.cryptoChart.qty) });
    const go = el('button', { type: 'submit', class: 'ubtn ubtn--primary' }, T.trade);
    const form = el('form', { class: 'loan__form' }, sides, el('label', { class: 'field__label', for: 'crypto-qty' }, T.qty), el('div', { class: 'chat__row' }, qty, go), el('p', { class: 'field__hint' }, T.fee));
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const online = phone.game.online;
      go.disabled = true;
      const result = await online.attempt(online.api.cryptoTrade({ assetId, side, qty: Number(qty.value) }));
      go.disabled = false;
      if (result) {
        await online.showOutcome(result.outcome);
        load();
      }
    });
    view.replaceChildren(
      el('p', { class: 'field__hint' }, T.intro), tabs,
      el('div', { class: 'wallet__balance' }, el('span', {}, `${T.price} ${asset.symbol}`), el('strong', {}, formatNumber(asset.price, locale, 2))),
      el('p', { class: 'field__hint' }, fmt(T.change, { change: formatPercent((asset.price - first) / first, locale) })),
      chart.node,
      el('p', {}, holding ? fmt(T.holding, { qty: formatNumber(holding.qty, locale, 4), avg: formatNumber(holding.avgPrice, locale, 2) }) : T.none),
      form);
    chart.draw();
  };

  return {
    id: 'crypto',
    icon: 'crypto',
    mount(node, p) {
      view = node;
      phone = p;
      view.append(el('p', {}, CONFIG.ui.phone.loading));
      load();
      timer = setInterval(() => !view?.querySelector('input:focus') && load(), CONFIG.cryptoChart.poll * 1000);
    },
    unmount() {
      clearInterval(timer);
      view = null;
    },
  };
};
