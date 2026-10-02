import { CONFIG } from '../config.js';
import { saveSettings } from '../core/settings.js';
import { focusFirst, trapFocus } from './dom.js';
import { pixelIcon } from './icons.js';
import { loginForm } from './LoginForm.js';
import { el, fmt, keysFor } from './text.js';

/**
 * The first start: what the game is about (controls, the phone, the city and the arena, safe play), then the guest
 * login. Without a server it only explains and the player goes on to Solo.
 */
export class Welcome {
  constructor(root, game) {
    this.game = game;
    this.node = root.querySelector('#welcome');
    this.release = null;
  }

  get open() {
    return !this.node.hidden;
  }

  showIfFirst() {
    if (!this.game.settings.welcomed) this.show();
  }

  show() {
    const W = CONFIG.ui.welcome;
    const vars = { phone: keysFor('phone'), map: keysFor('map'), emote: keysFor('emote') };
    const items = W.sections.map((s) => {
      const icon = el('span', { class: 'welcome__icon', 'aria-hidden': 'true' });
      icon.innerHTML = pixelIcon(s.icon, 32);
      return el('li', { class: 'welcome__item' }, icon, el('div', {}, el('h3', { class: 'sheet__subtitle' }, s.title), el('p', {}, fmt(s.body, vars))));
    });
    const next = el('button', { type: 'button', class: 'ubtn ubtn--primary', 'data-autofocus': '' }, W.next);
    const later = el('button', { type: 'button', class: 'ubtn' }, W.later);
    next.addEventListener('click', () => this.next());
    later.addEventListener('click', () => this.done());
    this.render(el('h2', { class: 'sheet__title', id: 'welcome-title' }, W.title), el('p', { class: 'sheet__lead' }, W.intro),
      el('ul', { class: 'welcome__list' }, ...items), el('div', { class: 'sheet__actions' }, next, later));
  }

  render(...children) {
    this.release?.();
    const sheet = el('div', { class: 'sheet welcome', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'welcome-title' }, ...children);
    this.node.replaceChildren(sheet);
    this.node.hidden = false;
    this.release = trapFocus(sheet, () => {
      this.done();
      return true;
    });
    focusFirst(sheet);
  }

  /** After the introduction: the login when a server is there, otherwise straight to the game. */
  async next() {
    const online = this.game.online;
    if (online.status === 'connecting') await online.ready;
    if (online.status === 'online') {
      this.done();
      this.game.startWorld();
    } else if (online.status === 'login') {
      const W = CONFIG.ui.welcome;
      const close = el('button', { type: 'button', class: 'ubtn ubtn--ghost' }, W.later);
      close.addEventListener('click', () => this.done());
      this.render(el('h2', { class: 'sheet__title', id: 'welcome-title' }, CONFIG.ui.login.title),
        loginForm(this.game, (locale) => this.game.afterLogin(locale)), close);
    } else {
      this.done();
    }
  }

  done() {
    this.game.settings.welcomed = true;
    saveSettings(this.game.settings);
    this.release?.();
    this.release = null;
    this.node.hidden = true;
    this.game.menus.focusMenu();
  }
}
