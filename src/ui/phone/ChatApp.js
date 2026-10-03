import { CONFIG } from '../../config.js';
import { ChatThread } from '../ChatThread.js';
import { icon } from '../money.js';
import { el } from '../text.js';

/** Waiting for the player: an open conversation whose last line is not theirs. */
const waiting = (s) => s?.status === 'ACTIVE' && s.messages.at(-1)?.from !== 'PLAYER';

/**
 * Chat: conversations with people of the city and whoever writes to the phone, never with other players. The list of
 * threads (and the people of active quests to start with), then one thread (ui/ChatThread.js).
 */
export const chatApp = () => {
  let view = null;
  let phone = null;
  let thread = null;

  const list = () => {
    const T = CONFIG.ui.chat;
    const online = phone.game.online;
    const { threads, sessions } = online.stores.dialogue.get();
    const started = new Set(threads.map((t) => t.npcId));
    const people = online.stores.world.get().quests.filter((q) => q.npcId && q.status === 'ACTIVE' && !started.has(q.npcId));
    const row = (key, label, sub, fn, alert) => {
      const b = el('button', { type: 'button', class: 'inbox__item', 'data-focus-key': key }, icon('npc', 24),
        el('span', { class: 'inbox__text' }, el('strong', {}, label), el('span', {}, sub)), alert ? el('span', { class: 'dot', 'aria-hidden': 'true' }) : null);
      b.addEventListener('click', fn);
      return el('li', {}, b);
    };
    const items = [
      ...threads.map((t) => row(t.id, t.title, sessions[t.id]?.messages.at(-1)?.text ?? '', () => show({ dialogueId: t.id }), waiting(sessions[t.id]))),
      ...people.map((q) => row(q.id, online.npcName(q.npcId), q.title, () => show({ npcId: q.npcId }), true)),
    ];
    view.replaceChildren(items.length ? el('ul', { class: 'inbox', 'aria-label': T.threads }, ...items) : el('p', {}, T.empty));
  };

  const show = async ({ npcId, dialogueId }) => {
    const online = phone.game.online;
    const session = dialogueId ? await online.loadDialogue(dialogueId) : await online.startDialogue({ npcId });
    if (!session || !view) return;
    thread = new ChatThread(phone.game);
    thread.mount(view, session.id);
  };

  return {
    id: 'chat',
    icon: 'chat',
    badge: (game) => Object.values(game.online.stores.dialogue.get().sessions).filter(waiting).length,
    mount(node, p, data) {
      view = node;
      phone = p;
      thread = null;
      if (data?.npcId || data?.dialogueId) show(data);
      else list();
    },
    update() {
      if (thread) thread.update();
      else list();
    },
    back() {
      if (!thread) return false;
      thread.unmount();
      thread = null;
      list();
      return true;
    },
    unmount() {
      thread?.unmount();
      thread = null;
      view = null;
    },
  };
};
