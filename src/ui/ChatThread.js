import { CONFIG } from '../config.js';
import { DIALOGUE } from '../../shared/src/constants.js';
import { realDataKinds, realDataWarning } from './LoginForm.js';
import { el, fmt } from './text.js';

const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * One conversation with an NPC (a DialogueSession), in the phone's chat or face to face: the lines as bubbles (the NPC
 * left, you right, the game in the middle), the choices as buttons and, when the scenario asks an open question, a
 * text field. Free text is checked for real personal data before it goes; the server decides (REAL_DATA_BLOCKED) and
 * the answer is explained. New NPC lines come one by one after a moment of "typing".
 */
export class ChatThread {
  constructor(game) {
    this.game = game;
    this.node = null;
    this.sessionId = null;
    this.shown = new Map();       // session id → lines already revealed
    this.timer = null;
  }

  get T() {
    return CONFIG.ui.chat;
  }

  session() {
    return this.game.online.stores.dialogue.get().sessions[this.sessionId];
  }

  title() {
    return this.game.online.stores.dialogue.get().threads.find((t) => t.id === this.sessionId)?.title ?? '';
  }

  mount(node, sessionId) {
    this.node = node;
    this.sessionId = sessionId;
    this.log = el('ol', { class: 'chat__log', 'aria-live': 'polite' });
    this.typing = el('p', { class: 'chat__typing', hidden: '' });
    this.choices = el('div', { class: 'chat__choices' });
    this.form = this.buildForm();
    node.replaceChildren(el('div', { class: 'chat' }, this.log, this.typing, this.choices, this.form));
    if (!this.shown.has(sessionId)) this.shown.set(sessionId, Math.max(0, (this.session()?.messages.length ?? 1) - 1));
    this.update();
  }

  unmount() {
    clearTimeout(this.timer);
    this.node = null;
  }

  buildForm() {
    const T = this.T;
    const id = `chat-${Math.random().toString(36).slice(2, 8)}`;
    this.input = el('textarea', { class: 'field__input', id, rows: '2', maxlength: String(DIALOGUE.maxMessageLength), 'aria-describedby': `${id}-hint ${id}-warn`, placeholder: T.placeholder });
    this.warn = el('p', { class: 'note note--warning', id: `${id}-warn`, hidden: '', role: 'status' });
    this.input.addEventListener('input', () => this.note(realDataWarning(this.input.value)));
    this.input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        this.form.requestSubmit();
      }
    });
    const form = el('form', { class: 'chat__form' },
      el('label', { class: 'field__hint', for: id, id: `${id}-hint` }, T.freeTextHint),
      el('div', { class: 'chat__row' }, this.input, el('button', { type: 'submit', class: 'ubtn ubtn--primary' }, T.send)),
      this.warn);
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      this.sendText();
    });
    return form;
  }

  note(text, kind = 'warning') {
    this.warn.hidden = !text;
    this.warn.className = `note note--${kind}`;
    this.warn.textContent = text;
  }

  async sendText() {
    const text = this.input.value.trim();
    if (!text) return;
    const result = await this.game.online.dialogueMessage(this.sessionId, text);
    if (result?.blocked) {
      this.note(fmt(this.T.blocked, { kinds: realDataKinds(text) || CONFIG.ui.errors.REAL_DATA_BLOCKED }), 'bad');
      return;
    }
    if (result) {
      this.input.value = '';
      this.note('');
    }
  }

  async choose(choiceId) {
    for (const b of this.choices.querySelectorAll('button')) b.disabled = true;
    await this.game.online.dialogueChoice(this.sessionId, choiceId);
  }

  /** Redraws from the store; reveals new NPC lines one by one. */
  update() {
    if (!this.node) return;
    const s = this.session();
    if (!s) return;
    const T = this.T;
    let shown = this.shown.get(s.id) ?? 0;
    // The player's own lines show at once, the others after a moment of typing.
    while (shown < s.messages.length && s.messages[shown].from === 'PLAYER') shown++;
    const waiting = shown < s.messages.length;
    if (waiting && !this.timer) {
      const delay = reducedMotion() ? 0 : CONFIG.chat.typing * 1000;
      this.timer = setTimeout(() => {
        this.timer = null;
        this.shown.set(s.id, (this.shown.get(s.id) ?? 0) + 1);
        this.update();
      }, delay);
    }
    this.shown.set(s.id, shown);
    const lines = s.messages.slice(0, shown);
    const name = this.title();
    this.log.replaceChildren(...lines.map((m) => el('li', { class: `bubble bubble--${m.from.toLowerCase()}` },
      el('span', { class: 'bubble__who' }, m.from === 'NPC' ? name : m.from === 'PLAYER' ? T.you : T.system),
      el('span', { class: 'bubble__text' }, m.text))));
    this.typing.hidden = !waiting;
    this.typing.textContent = fmt(T.typing, { name });
    const done = !waiting;
    this.choices.replaceChildren(...(done && s.status === 'ACTIVE' ? s.pendingChoices ?? [] : []).map((c) => {
      const b = el('button', { type: 'button', class: 'ubtn' }, c.label);
      b.addEventListener('click', () => this.choose(c.id));
      return b;
    }));
    if (done && s.status === 'FINISHED') this.choices.replaceChildren(el('p', { class: 'note note--info' }, T.finished));
    this.form.hidden = !(done && s.status === 'ACTIVE' && s.allowsFreeText);
    this.log.lastElementChild?.scrollIntoView({ block: 'end' });
    if (done && s.status === 'FINISHED') this.game.online.revealOutcome?.(s.id);
  }
}
