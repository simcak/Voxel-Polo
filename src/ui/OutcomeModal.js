import { CONFIG } from '../config.js';
import { formatSigned } from '../core/format.js';
import { focusFirst, trapFocus } from './dom.js';
import { coins, delta, icon } from './money.js';
import { el } from './text.js';

const VERDICT_ICON = { GOOD: 'good', NEUTRAL: 'neutral', BAD: 'bad' };
const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * After every educational decision (DecisionOutcome): the verdict (an icon and a word, not colour alone), the coins
 * counting up, the amount before and after tax, what happened and why, and "what if you had chosen differently" for
 * the other paths. Friendly, never preachy: the texts come from the server.
 */
export class OutcomeModal {
  constructor(root, game) {
    this.game = game;
    this.node = root.querySelector('#outcome');
    this.queue = [];
    game.registerPanel('outcome', { open: () => {}, close: () => this.hide(), onEscape: () => false });
  }

  get open() {
    return !this.node.hidden;
  }

  /** Shows an outcome (one after another when several come); resolves when the player closes it. */
  show(outcome) {
    if (!outcome) return Promise.resolve();
    return new Promise((resolve) => {
      this.queue.push({ outcome, resolve });
      if (this.queue.length === 1) this.render();
    });
  }

  render() {
    const { outcome } = this.queue[0];
    const T = CONFIG.ui.outcome;
    // Over the city with the mouse locked: the outcome frees it like a panel; over a panel it just covers it.
    this.ownPanel = this.game.ui === 'playing' && this.game.openPanel('outcome');
    const amount = el('strong', { class: `outcome__coins delta delta--${outcome.coinsDelta > 0 ? 'up' : outcome.coinsDelta < 0 ? 'down' : 'zero'}` });
    const parts = [
      el('div', { class: `outcome__verdict verdict verdict--${outcome.verdict.toLowerCase()}` }, icon(VERDICT_ICON[outcome.verdict], 28), el('span', {}, T.verdict[outcome.verdict])),
      el('h2', { class: 'sheet__title', id: 'outcome-title' }, outcome.title),
      el('div', { class: 'outcome__money' }, el('span', { class: 'outcome__label' }, T.coins), amount),
    ];
    if (outcome.grossAmount !== undefined && outcome.grossAmount !== null) {
      parts.push(el('table', { class: 'outcome__tax' }, el('tbody', {},
        el('tr', {}, el('th', {}, T.before), el('td', {}, coins(outcome.grossAmount))),
        el('tr', {}, el('th', {}, T.tax), el('td', {}, `− ${coins(outcome.taxAmount)}`)),
        el('tr', { class: 'is-total' }, el('th', {}, T.after), el('td', {}, coins(outcome.netAmount))))));
    }
    parts.push(el('section', { class: 'outcome__lesson' }, el('h3', { class: 'sheet__subtitle' }, T.lesson), el('p', {}, outcome.explanation)));
    if (outcome.alternativePaths?.length) {
      parts.push(el('section', { class: 'outcome__alts' }, el('h3', { class: 'sheet__subtitle' }, T.alternatives),
        el('ul', { class: 'cards' }, ...outcome.alternativePaths.map((p) => el('li', { class: 'card' },
          el('div', { class: 'card__head' }, el('strong', {}, p.choiceLabel), delta(p.coinsDelta)),
          el('p', {}, p.outcomeSummary))))));
    }
    const ok = el('button', { type: 'button', class: 'ubtn ubtn--primary', 'data-autofocus': '' }, T.ok);
    ok.addEventListener('click', () => this.next());
    parts.push(el('div', { class: 'sheet__actions' }, ok));
    const sheet = el('div', { class: 'sheet outcome', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'outcome-title' }, ...parts);
    this.node.replaceChildren(sheet);
    this.node.hidden = false;
    this.release = trapFocus(sheet, () => {
      this.next();
      return true;
    });
    focusFirst(sheet);
    this.countUp(amount, outcome.coinsDelta);
    this.game.sfx.play(outcome.verdict === 'BAD' ? 'denied' : outcome.verdict === 'GOOD' ? 'goal' : 'notice');
  }

  /** The coins count up from 0 to the change (shown at once with reduced motion). */
  countUp(node, target) {
    const locale = CONFIG.locale.current;
    const duration = CONFIG.economyUi.countUp * 1000;
    if (reducedMotion() || !target) {
      node.textContent = formatSigned(target, locale);
      return;
    }
    const start = performance.now();
    const step = (now) => {
      const k = Math.min(1, (now - start) / duration);
      node.textContent = formatSigned(Math.round(target * (1 - (1 - k) ** 3)), locale);
      if (k < 1 && node.isConnected) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  next() {
    const done = this.queue.shift();
    this.release?.();
    done?.resolve();
    if (this.queue.length) {
      this.render();
      return;
    }
    this.hide();
    if (this.ownPanel && this.game.ui === 'outcome') this.game.closePanel();
  }

  hide() {
    this.node.hidden = true;
    this.release?.();
  }
}
