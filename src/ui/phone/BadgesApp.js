import { CONFIG } from '../../config.js';
import { SOLANA_CLUSTER } from '../../../shared/src/constants.js';
import { isSolanaAddress } from '../../../shared/src/realData.js';
import { icon, when } from '../money.js';
import { el, fmt } from '../text.js';

/** An address shortened to its ends (ABCD…WXYZ). */
const short = (address) => {
  const n = CONFIG.badges.addressEnds;
  return address.length > 2 * n ? `${address.slice(0, n)}…${address.slice(-n)}` : address;
};

const explorerLink = (signature) => `${CONFIG.badges.explorer}/tx/${signature}?cluster=${SOLANA_CLUSTER}`;

/**
 * Badges: every badge there is, the earned ones first, with where it stands on the way to Solana (the server mints it, the
 * player needs no wallet). A parent or teacher can have copies sent to their own wallet by its public address.
 */
export const badgesApp = () => {
  let view = null;
  let phone = null;
  let address = '';
  let invalid = false;

  const card = (def, badge) => {
    const T = CONFIG.ui.badges;
    const status = badge?.status ?? 'LOCKED';
    return el('li', { class: `quest badge-card badge-card--${status.toLowerCase()}` },
      el('div', { class: 'quest__head' }, icon('badge', 24), el('strong', {}, def.name), el('span', { class: 'chip-label' }, T.status[status])),
      el('p', {}, def.description),
      badge ? el('p', { class: 'field__hint' }, fmt(T.earnedAt, { date: when(badge.earnedAt) })) : null,
      badge?.signature ? el('a', { class: 'ubtn ubtn--small', href: explorerLink(badge.signature), target: '_blank', rel: 'noopener' }, T.explorer) : null);
  };

  const claimForm = (earned) => {
    const T = CONFIG.ui.badges;
    const input = el('input', { type: 'text', class: 'field__input', id: 'badge-claim', 'data-focus-key': 'badge-claim', value: address, autocomplete: 'off', spellcheck: 'false' });
    const error = el('p', { class: 'note note--warning', role: 'status' }, T.claimInvalid);
    error.hidden = !invalid;
    const send = el('button', { type: 'submit', class: 'ubtn ubtn--small' }, T.claimButton);
    const form = el('form', { class: 'field', novalidate: '' },
      el('h3', { class: 'sheet__subtitle' }, T.claimTitle),
      el('p', { class: 'field__hint' }, T.claimNote),
      el('label', { class: 'field__label', for: 'badge-claim' }, T.claimLabel), input, error, send,
      earned[0]?.claimedTo ? el('p', { class: 'field__hint' }, fmt(T.claimedTo, { address: short(earned[0].claimedTo) })) : null);
    input.addEventListener('input', () => {
      address = input.value.trim();
    });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      invalid = !isSolanaAddress(address);
      if (invalid) return render();
      if (await phone.game.online.claimBadges(address)) address = '';
    });
    return form;
  };

  const render = () => {
    const T = CONFIG.ui.badges;
    const { defs, earned } = phone.game.online.stores.badges.get();
    if (!defs.length) {
      view.replaceChildren(el('p', {}, CONFIG.ui.phone.loading));
      return;
    }
    const byId = new Map(earned.map((b) => [b.badgeId, b]));
    view.replaceChildren(
      el('p', { class: 'field__hint' }, T.intro),
      el('h3', { class: 'sheet__subtitle' }, fmt(T.progress, { n: earned.length, total: defs.length })),
      el('ul', { class: 'quests' }, ...[...defs].sort((a, b) => byId.has(b.id) - byId.has(a.id)).map((d) => card(d, byId.get(d.id)))),
      earned.length ? claimForm(earned) : null);
  };

  return {
    id: 'badges',
    icon: 'badge',
    mount(node, p) {
      view = node;
      phone = p;
      phone.game.online.refreshBadges();
      render();
    },
    update: () => render(),
    unmount() {
      view = null;
    },
  };
};
