import { CONFIG } from '../config.js';
import { ChatThread } from './ChatThread.js';
import { focusFirst, trapFocus } from './dom.js';
import { icon } from './money.js';
import { el, fmt } from './text.js';

/**
 * Face to face with somebody of the city (a panel of the open world: flown to an NPC or a puzzle and pressed Enter):
 * the same conversation as in the phone, bigger, with the person's name.
 */
export class DialoguePanel {
  constructor(root, game) {
    this.game = game;
    this.node = root.querySelector('#dialogue');
    this.thread = new ChatThread(game);
    game.registerPanel('dialogue', this);
    game.online.stores.dialogue.on(() => !this.node.hidden && this.thread.update());
  }

  async open({ npcId, scenarioId, title }) {
    const T = CONFIG.ui.chat;
    const leave = el('button', { type: 'button', class: 'ubtn' }, T.close);
    leave.addEventListener('click', () => this.game.closePanel());
    const body = el('div', { class: 'dialogue__body' }, el('p', {}, CONFIG.ui.phone.loading));
    const sheet = el('div', { class: 'sheet dialogue', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'dialogue-title' },
      el('header', { class: 'dialogue__head' }, icon('npc', 40), el('h2', { class: 'sheet__title', id: 'dialogue-title' }, fmt(T.talkTo, { name: title ?? '' }))),
      body, el('div', { class: 'sheet__actions' }, leave));
    this.node.replaceChildren(sheet);
    this.node.hidden = false;
    this.release = trapFocus(sheet);
    focusFirst(sheet);
    const session = await this.game.online.startDialogue({ npcId, scenarioId, title });
    if (!session || this.node.hidden) return;
    this.thread.mount(body, session.id);
    focusFirst(body);
  }

  close() {
    this.thread.unmount();
    this.node.hidden = true;
    this.release?.();
  }
}
