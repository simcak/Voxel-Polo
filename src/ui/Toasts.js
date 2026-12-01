import { CONFIG } from '../config.js';
import { pixelIcon } from './icons.js';
import { el } from './text.js';

const KIND_ICON = { INFO: 'info', WARNING: 'warning' };
const ICON_SIZE = 24;            // px of the pixel icon

/** Tips in the corner, also during a match (the Linux touchpad tip). */
export class Toasts {
  constructor(root, game) {
    this.game = game;
    this.node = root.querySelector('#toasts');
  }

  /** { kind: 'INFO' | 'WARNING', title, body }. */
  show({ kind = 'INFO', title, body = '' }) {
    const T = CONFIG.toasts;
    const close = el('button', { type: 'button', class: 'toast__close', 'aria-label': CONFIG.ui.toasts.close }, '×');
    const text = el('div', { class: 'toast__text' }, el('strong', {}, title), body ? el('span', {}, body) : null);
    const icon = el('span', { class: 'icon', 'aria-hidden': 'true' });
    icon.innerHTML = pixelIcon(KIND_ICON[kind] ?? KIND_ICON.INFO, ICON_SIZE);
    const toast = el('div', { class: `toast toast--${kind.toLowerCase()}`, role: kind === 'WARNING' ? 'alert' : 'status' }, icon, text, close);
    const remove = () => toast.remove();
    close.addEventListener('click', remove);
    this.node.prepend(toast);
    while (this.node.children.length > T.max) this.node.lastChild.remove();
    setTimeout(remove, T.life * 1000);
    this.game.sfx.play('notice');
  }
}
