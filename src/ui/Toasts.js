import { CONFIG } from '../config.js';
import { icon } from './money.js';
import { el } from './text.js';

const KIND_ICON = { INFO: 'info', WARNING: 'warning', REWARD: 'coin', TAX: 'tax', AUCTION: 'auction', MATCH: 'trophy', BADGE: 'badge' };

/**
 * Notifications in the corner (also during a match, when the phone stays shut): the server's `notification` events,
 * new messages, prizes. A toast with an action opens it (while flying over the city).
 */
export class Toasts {
  constructor(root, game) {
    this.game = game;
    this.node = root.querySelector('#toasts');
  }

  /** { kind, title, body } (a Notification) and optionally `action` () => void. */
  show({ kind = 'INFO', title, body = '' }, action = null) {
    const T = CONFIG.toasts;
    const close = el('button', { type: 'button', class: 'toast__close', 'aria-label': CONFIG.ui.toasts.close }, '×');
    const text = el('div', { class: 'toast__text' }, el('strong', {}, title), body ? el('span', {}, body) : null);
    const toast = el('div', { class: `toast toast--${kind.toLowerCase()}`, role: kind === 'WARNING' || kind === 'TAX' ? 'alert' : 'status' },
      icon(KIND_ICON[kind] ?? 'info', 24), text, close);
    if (action) {
      text.classList.add('is-action');
      text.setAttribute('role', 'button');
      text.tabIndex = 0;
      const go = () => {
        remove();
        action();
      };
      text.addEventListener('click', go);
      text.addEventListener('keydown', (e) => (e.key === 'Enter' || e.key === ' ') && go());
    }
    const remove = () => toast.remove();
    close.addEventListener('click', remove);
    this.node.prepend(toast);
    while (this.node.children.length > T.max) this.node.lastChild.remove();
    setTimeout(remove, T.life * 1000);
    this.game.sfx.play('notice');
  }
}
