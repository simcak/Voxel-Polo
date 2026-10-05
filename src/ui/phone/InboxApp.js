import { CONFIG } from '../../config.js';
import { INBOX_ACTIONS, INBOX_MAX_OPEN } from '../../../shared/src/constants.js';
import { realDataKinds, realDataWarning } from '../LoginForm.js';
import { icon, when } from '../money.js';
import { el, fmt } from '../text.js';
import { deepfakeVideo } from './deepfakeVideo.js';

const KIND_ICON = { EMAIL: 'inbox', SMS: 'chat', AD: 'star', VIDEO_AD: 'video', CHAT: 'chat' };

/**
 * Mail: e-mails, texts, ads and video ads, scams among genuine ones (whether a message is a scam only the server
 * knows). Ignore, report, reply, open the link, send details or invest: the server answers with the outcome. Sending
 * details asks what to send and warns before real personal data; the server refuses that too (REAL_DATA_BLOCKED).
 */
export const inboxApp = () => {
  let view = null;
  let phone = null;
  let openId = null;

  const T = () => CONFIG.ui.inbox;
  const messages = () => phone.game.online.stores.inbox.get().messages;

  function list() {
    const items = messages();
    if (!items.length) return [el('p', {}, CONFIG.ui.phone.empty)];
    // A full inbox gets no more messages (the server's rule): say so, it is a reason to deal with these.
    const full = items.filter((m) => !m.resolved).length >= INBOX_MAX_OPEN;
    return [...(full ? [el('p', { class: 'note note--info' }, T().full)] : []), el('ul', { class: 'inbox' }, ...items.map((m) => {
      const b = el('button', { type: 'button', class: `inbox__item ${m.resolved ? 'is-resolved' : 'is-new'}`, 'data-focus-key': m.id },
        icon(KIND_ICON[m.kind], 24),
        el('span', { class: 'inbox__text' }, el('strong', {}, m.sender), el('span', {}, m.subject)),
        el('span', { class: 'inbox__meta' }, el('time', { datetime: m.createdAt }, when(m.createdAt)), m.resolved ? el('small', {}, T().resolved) : el('span', { class: 'dot', 'aria-label': T().kinds[m.kind] })));
      b.addEventListener('click', () => {
        openId = m.id;
        render();
      });
      return el('li', {}, b);
    }))];
  }

  function shareForm(m, done) {
    const input = el('input', { type: 'text', class: 'field__input', autocomplete: 'off', spellcheck: 'false', 'aria-describedby': 'share-warn' });
    const warn = el('p', { class: 'note note--warning', id: 'share-warn', hidden: '', role: 'status' });
    input.addEventListener('input', () => {
      const text = realDataWarning(input.value);
      warn.hidden = !text;
      warn.textContent = text;
    });
    const send = el('button', { type: 'submit', class: 'ubtn ubtn--danger' }, T().share);
    const cancel = el('button', { type: 'button', class: 'ubtn ubtn--ghost' }, T().cancel);
    cancel.addEventListener('click', () => done(null));
    const form = el('form', { class: 'share' },
      el('label', { class: 'field' }, el('span', { class: 'field__label' }, T().shareTitle), input),
      warn, el('div', { class: 'sheet__actions' }, send, cancel));
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      done(input.value.trim(), warn);
    });
    setTimeout(() => input.focus(), 0);
    return form;
  }

  function detail(m) {
    const out = [el('div', { class: 'inbox__head' }, el('span', { class: 'chip-label' }, T().kinds[m.kind]), el('time', { datetime: m.createdAt }, when(m.createdAt))),
      el('p', { class: 'inbox__from' }, `${T().from}: `, el('strong', {}, m.sender)),
      el('h3', { class: 'sheet__subtitle' }, m.subject)];
    if (m.kind === 'VIDEO_AD') out.push(deepfakeVideo(T().video.caption));
    out.push(el('p', { class: 'inbox__body' }, m.body));
    if (m.dialogueId) { // a chat that opened a dialogue: answer it there
      const chat = el('button', { type: 'button', class: 'ubtn' }, icon('chat', 16), T().openChat);
      chat.addEventListener('click', () => phone.openApp('chat', { dialogueId: m.dialogueId }));
      out.push(chat);
    }
    if (m.resolved) {
      out.push(el('p', { class: 'note note--info' }, T().resolved));
      return out;
    }
    const actions = el('div', { class: 'inbox__actions' });
    const act = async (action, payload, warn) => {
      const result = await phone.game.online.inboxAction(m.id, action, payload);
      if (result?.blocked && warn) {
        warn.hidden = false;
        warn.textContent = fmt(T().blocked, { kinds: realDataKinds(payload) || CONFIG.ui.errors.REAL_DATA_BLOCKED });
      }
    };
    // Every action looks the same and comes in one order: nothing hints at what the right answer is.
    for (const action of INBOX_ACTIONS.filter((a) => m.availableActions.includes(a))) {
      const b = el('button', { type: 'button', class: 'ubtn' }, T().actions[action]);
      b.addEventListener('click', () => {
        if (action !== 'SHARE_DATA') return act(action);
        actions.replaceChildren(shareForm(m, (payload, warn) => (payload === null ? render() : act(action, payload, warn))));
      });
      actions.append(b);
    }
    out.push(actions);
    return out;
  }

  function render() {
    const m = openId && messages().find((x) => x.id === openId);
    if (openId && !m) openId = null;
    view.replaceChildren(...(m ? detail(m) : list()));
  }

  return {
    id: 'inbox',
    icon: 'inbox',
    badge: (game) => game.online.stores.inbox.get().messages.filter((m) => !m.resolved).length,
    mount(node, p, data) {
      view = node;
      phone = p;
      openId = data?.messageId ?? null;
      phone.game.online.refreshInbox();
      render();
    },
    update() {
      // Keep a half-typed answer: only redraw when no form is open.
      if (!view.querySelector('form')) render();
    },
    back() {
      if (!openId) return false;
      openId = null;
      render();
      return true;
    },
  };
};
