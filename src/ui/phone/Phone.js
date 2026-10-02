import { CONFIG } from '../../config.js';
import { arrowNav, focusFirst, focusables, trapFocus } from '../dom.js';
import { coins, icon } from '../money.js';
import { el, fmt } from '../text.js';

const HOURS = 24;
const MINUTES = 60;

/**
 * The player's phone (key P, a panel of the open world): a home screen of apps with badges, each app on its own
 * screen with Back. The world goes on meanwhile; Esc goes back, then closes. Without a server (or signed out) it
 * explains why there is no economy. Apps: { id, icon, badge(game), mount(view, phone, data), update?(), unmount?() }.
 */
export class Phone {
  constructor(root, game, apps) {
    this.game = game;
    this.node = root.querySelector('#phone');
    this.apps = new Map(apps.map((a) => [a.id, a]));
    this.current = null;
    this.build();
    game.registerPanel('phone', this);
    const stores = game.online.stores;
    for (const store of Object.values(stores)) store.on(() => this.changed());
  }

  get T() {
    return CONFIG.ui.phone;
  }

  build() {
    const T = this.T;
    this.clock = el('span', { class: 'phone__clock' });
    this.balance = el('strong', { class: 'phone__balance' });
    this.title = el('h2', { class: 'phone__title', id: 'phone-title' }, T.title);
    this.view = el('div', { class: 'phone__screen' });
    const nav = (label, fn, text) => {
      const b = el('button', { type: 'button', class: 'phone__navbtn', 'aria-label': label, title: label }, text);
      b.addEventListener('click', fn);
      return b;
    };
    this.backButton = nav(T.back, () => this.back(), '←');
    this.sheet = el('aside', { class: 'phone', role: 'dialog', 'aria-labelledby': 'phone-title' },
      el('header', { class: 'phone__bar' }, this.clock, this.title, this.balance),
      this.view,
      el('nav', { class: 'phone__nav' }, this.backButton, nav(T.home, () => this.home(), '○'), nav(T.close, () => this.game.closePanel(), '×')));
    this.node.append(this.sheet);
    arrowNav(this.sheet);
  }

  /** Opens the phone, on an app when `arg.app` is given (with `arg.data` for it). */
  open(arg = {}) {
    this.node.hidden = false;
    this.release = trapFocus(this.sheet);
    this.game.online.refreshPhone?.();
    if (arg.app) this.openApp(arg.app, arg.data);
    else this.home();
  }

  close() {
    this.current?.unmount?.();
    this.current = null;
    this.node.hidden = true;
    this.release?.();
  }

  /** Esc: back inside the app, then to the home screen, then the phone closes. */
  onEscape() {
    if (!this.current) return false;
    this.back();
    return true;
  }

  back() {
    if (!this.current?.back?.()) this.home();
  }

  get available() {
    return this.game.online.status === 'online';
  }

  /** The home screen; `focus`: the first tile takes the keyboard (not when it is only redrawn). */
  home({ focus = true } = {}) {
    const T = this.T;
    this.current?.unmount?.();
    this.current = null;
    this.title.textContent = T.title;
    this.backButton.disabled = true;
    this.renderBar();
    if (!this.available) {
      const offline = this.game.online.status === 'offline';
      this.view.replaceChildren(el('div', { class: 'phone__notice' }, icon(offline ? 'info' : 'lock', 40),
        el('h3', { class: 'sheet__subtitle' }, offline ? T.offlineTitle : T.loginTitle), el('p', {}, offline ? T.offline : T.login)));
      return;
    }
    const tiles = CONFIG.phone.apps.map((id) => this.apps.get(id)).filter(Boolean).map((app) => {
      const badge = app.badge?.(this.game) ?? 0;
      const label = T.apps[app.id];
      const b = el('button', { type: 'button', class: 'apptile', 'data-focus-key': app.id, 'aria-label': badge ? `${label}, ${fmt(T.unread, { n: badge })}` : label },
        icon(app.icon, 32), el('span', {}, label), badge ? el('span', { class: 'badge', 'aria-hidden': 'true' }, String(badge)) : null);
      b.addEventListener('click', () => this.openApp(app.id));
      return b;
    });
    this.view.replaceChildren(el('div', { class: 'apptiles' }, ...tiles));
    if (focus) focusFirst(this.view);
  }

  openApp(id, data) {
    const app = this.apps.get(id);
    if (!app || !this.available) return this.home();
    this.current?.unmount?.();
    this.current = app;
    this.title.textContent = this.T.apps[id];
    this.backButton.disabled = false;
    this.renderBar();
    this.view.replaceChildren();
    app.mount(this.view, this, data);
    focusFirst(this.view);
  }

  /**
   * A store changed: the bar, the badges of the home screen, the open app. Keyboard focus stays on the same element
   * (found again by its data-focus-key, else by its place).
   */
  changed() {
    if (this.node.hidden) return;
    const active = document.activeElement;
    const key = this.view.contains(active) ? active.dataset.focusKey : undefined;
    const at = focusables(this.view).indexOf(active);
    this.renderBar();
    if (!this.current) this.home({ focus: false });
    else this.current.update?.();
    if (this.view.contains(document.activeElement)) return;
    const after = focusables(this.view);
    const again = (key && this.view.querySelector(`[data-focus-key="${CSS.escape(key)}"]`)) || (at >= 0 ? after[Math.min(at, after.length - 1)] : null);
    if (again) again.focus({ preventScroll: true });
    else if (!document.activeElement || document.activeElement === document.body) focusFirst(this.view); // nothing to focus until its data came
  }

  renderBar() {
    const wallet = this.game.online.stores.wallet.get().wallet;
    this.balance.replaceChildren(icon('coin', 16), wallet ? coins(wallet.coins) : '–');
    this.balance.setAttribute('aria-label', `${this.T.balance}: ${wallet ? fmt(this.T.coins, { n: coins(wallet.coins) }) : '–'}`);
  }

  /** The game clock in the bar, every frame while open. */
  update() {
    if (this.node.hidden) return;
    const t = this.game.dayClock.time;
    const minutes = Math.floor(t * HOURS * MINUTES);
    const text = `${String(Math.floor(minutes / MINUTES) % CONFIG.phone.clock).padStart(2, '0')}:${String(minutes % MINUTES).padStart(2, '0')}`;
    if (this.clock.textContent !== text) this.clock.textContent = text;
    this.current?.tick?.();
  }
}
