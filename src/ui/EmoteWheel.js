import { CONFIG } from '../config.js';
import { EMOTES, REALTIME } from '../../shared/src/constants.js';
import { EVENTS } from '../../shared/src/events.js';
import { pixelIcon } from './icons.js';
import { el, fmt, keysFor } from './text.js';

const DIGIT = /^Digit(\d)$/;
const DIGITS = 10;               // keys 1 … 9, 0 pick the emotes in order

/**
 * The emote wheel (key G): the only way to say something to other players, ten fixed emotes (EMOTES). With the mouse
 * locked: hold G, move the mouse towards one, let go. Without: G opens it, arrows and Enter pick. Keys 1–0 pick
 * directly, Esc cancels. Online the server passes it to everybody near (rate limited); alone it shows over your rider.
 */
export class EmoteWheel {
  constructor(root, game) {
    this.game = game;
    this.node = root.querySelector('#emotes');
    this.items = EMOTES.map((id, i) => {
      const angle = (i / EMOTES.length) * Math.PI * 2 - Math.PI / 2;
      const b = el('button', { type: 'button', class: 'wheel__item', style: { '--x': `${Math.cos(angle)}`, '--y': `${Math.sin(angle)}` }, 'aria-label': `${(i + 1) % DIGITS} · ${CONFIG.ui.emotes.names[id]}` });
      b.innerHTML = pixelIcon(id, 32);
      b.append(el('span', {}, CONFIG.ui.emotes.names[id]));
      b.addEventListener('click', () => this.send(id));
      return b;
    });
    this.hint = el('p', { class: 'wheel__hint' });
    this.node.append(el('div', { class: 'wheel', role: 'menu', 'aria-label': CONFIG.ui.emotes.title, style: { '--r': `${CONFIG.emotes.wheel.radius}px` } }, ...this.items, this.hint));
    this.cursor = { x: 0, y: 0 };
    this.picked = -1;
    this.sentAt = -Infinity;
    game.events.on('ui:key', ({ code }) => this.onKey(code));
  }

  get open() {
    return !this.node.hidden;
  }

  get allowed() {
    return this.game.ui === 'playing' && !!this.game.ctx.player;
  }

  show() {
    this.hold = this.game.input.locked;
    this.cursor = { x: 0, y: 0 };
    this.pick(-1);
    const T = CONFIG.ui.emotes;
    const cooling = performance.now() / 1000 - this.sentAt < REALTIME.emoteCooldownSec;
    this.hint.textContent = cooling ? T.cooldown : fmt(this.hold ? T.hint : T.hintFree, { key: keysFor('emote') });
    this.node.hidden = false;
    if (!this.hold) this.items[0].focus({ preventScroll: true });
  }

  hide() {
    this.node.hidden = true;
  }

  pick(index) {
    this.picked = index;
    this.items.forEach((b, i) => b.classList.toggle('is-picked', i === index));
  }

  onKey(code) {
    if (CONFIG.controls.keys.emote.includes(code) && !this.open && this.allowed) return this.show();
    if (!this.open) return;
    const digit = DIGIT.exec(code);
    if (digit) this.send(EMOTES[(Number(digit[1]) + DIGITS - 1) % DIGITS]);
    else if (!this.hold && (code === 'ArrowRight' || code === 'ArrowDown')) this.step(1);
    else if (!this.hold && (code === 'ArrowLeft' || code === 'ArrowUp')) this.step(-1);
    else if (!this.hold && code === 'Enter' && this.picked >= 0) this.send(EMOTES[this.picked]);
  }

  step(by) {
    const index = (Math.max(0, this.picked) + by + EMOTES.length) % EMOTES.length;
    this.pick(index);
    this.items[index].focus({ preventScroll: true });
  }

  /** Every frame (before the player steers): the locked mouse moves the pick, letting go of G sends it. */
  update() {
    if (!this.open) return;
    if (!this.allowed) return this.hide();
    const input = this.game.input;
    if (!this.hold) return;
    const { dx, dy } = input.takeMouseDelta(); // the scooter does not turn meanwhile
    const W = CONFIG.emotes.wheel;
    this.cursor.x += dx;
    this.cursor.y += dy;
    const length = Math.hypot(this.cursor.x, this.cursor.y);
    if (length > W.radius) {
      this.cursor.x *= W.radius / length;
      this.cursor.y *= W.radius / length;
    }
    if (length > W.radius * W.deadzone) {
      const angle = Math.atan2(this.cursor.y, this.cursor.x) + Math.PI / 2;
      this.pick(Math.round(((angle / (Math.PI * 2)) * EMOTES.length + EMOTES.length) % EMOTES.length) % EMOTES.length);
    }
    if (!input.isDown('emote')) {
      if (this.picked >= 0) this.send(EMOTES[this.picked]);
      else this.hide();
    }
  }

  send(emoteId) {
    this.hide();
    const now = performance.now() / 1000;
    if (now - this.sentAt < REALTIME.emoteCooldownSec) return;
    this.sentAt = now;
    const { online, worldPlayers } = this.game;
    if (online.worldId) online.realtime.send(EVENTS.EMOTE_SEND, { emoteId }); // the server shows it to everybody
    else worldPlayers.showOwn(emoteId);
  }
}
