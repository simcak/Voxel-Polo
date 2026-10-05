import { CONFIG } from '../config.js';
import { el, fmt } from './text.js';

/**
 * Developer tools of the mocks (only in a development build with the mocks on, key CONFIG.devPanel.key): coins, a
 * scam chat, a tax debt due later or overdue, the end of an auction, badges on the sample chain, time moved on, a fresh
 * mock.
 */
export class DevPanel {
  constructor(root, game) {
    this.game = game;
    this.node = el('aside', { class: 'devpanel', hidden: '', role: 'dialog', 'aria-label': CONFIG.ui.dev.title });
    root.append(this.node);
    window.addEventListener('keydown', (e) => {
      if (e.code === CONFIG.devPanel.key) {
        e.preventDefault();
        this.toggle();
      }
    });
  }

  toggle() {
    const dev = this.game.online.dev;
    if (!dev) return;
    this.node.hidden = !this.node.hidden;
    if (this.node.hidden) return;
    const T = CONFIG.ui.dev;
    const D = CONFIG.devPanel;
    const after = () => this.game.online.afterMoney();
    const button = (label, fn) => {
      const b = el('button', { type: 'button', class: 'ubtn ubtn--small' }, label);
      b.addEventListener('click', () => {
        fn();
        after();
      });
      return b;
    };
    this.node.replaceChildren(el('strong', {}, T.title),
      button(fmt(T.coins, { n: D.coins }), () => dev.addCoins(D.coins)),
      button(T.scam, () => dev.triggerScam()),
      button(T.fillInbox, () => dev.fillInbox()),
      button(fmt(T.taxDue, { n: D.taxDebt }), () => dev.setTaxDebt(D.taxDebt, false)),
      button(fmt(T.taxOverdue, { n: D.taxDebt }), () => dev.setTaxDebt(D.taxDebt, true)),
      button(T.endAuction, () => dev.endAuction()),
      button(T.demoBadge, () => dev.mintDemoBadges()),
      ...D.advance.map((h) => button(fmt(T.advance, { h }), () => dev.advance(h))),
      button(T.reset, () => {
        dev.reset();
        location.reload();
      }),
      button(T.close, () => (this.node.hidden = true)));
  }
}
