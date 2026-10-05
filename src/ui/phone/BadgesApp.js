import { CONFIG } from '../../config.js';
import { SOLANA_CLUSTER } from '../../../shared/src/constants.js';
import { isSolanaAddress } from '../../../shared/src/realData.js';
import { formatNumber } from '../../core/format.js';
import { icon, when } from '../money.js';
import { el, fmt } from '../text.js';

/** An address shortened to its ends (ABCD…WXYZ). */
const short = (address) => {
  const n = CONFIG.badges.addressEnds;
  return address.length > 2 * n ? `${address.slice(0, n)}…${address.slice(-n)}` : address;
};

const explorerLink = (signature) => `${CONFIG.badges.explorer}/tx/${signature}?cluster=${SOLANA_CLUSTER}`;

/** A transaction on the explorer; on the sample chain only a note (the real explorer does not know made-up ones). */
const explorerButton = (signature, sample) => (sample
  ? el('span', { class: 'chip-label' }, CONFIG.ui.badges.sampleLink)
  : el('a', { class: 'ubtn ubtn--small', href: explorerLink(signature), target: '_blank', rel: 'noopener' }, CONFIG.ui.badges.explorer));

const step = (title, ...body) => el('li', { class: 'quest' }, el('strong', {}, title), ...body);

/** The minting transaction of a badge as a story: who paid, the fee, when, what happened, the signature. */
function story(tx, sample) {
  const T = CONFIG.ui.badges.tx;
  const B = CONFIG.badges;
  const locale = CONFIG.locale.current;
  const time = tx.blockTime === null ? '' : when(new Date(tx.blockTime * 1000).toISOString());
  return el('ol', { class: 'quests' },
    step(T.payerTitle, el('p', {}, fmt(T.payer, { payer: short(tx.feePayer) }))),
    step(T.feeTitle, el('p', {}, fmt(T.fee, { lamports: formatNumber(tx.feeLamports, locale), sol: formatNumber(tx.feeLamports / B.lamportsPerSol, locale, B.solDigits) }))),
    step(T.whenTitle, el('p', {}, fmt(T.when, { time, slot: formatNumber(tx.slot, locale) }))),
    step(T.stepsTitle, el('ol', {}, ...tx.steps.map((s) => el('li', {}, `${T.programs[s.program]}: ${T.steps[s.action] ?? T.steps.unknown}`)))),
    step(T.signatureTitle, el('p', { class: 'badge-story__signature' }, fmt(T.signature, { signature: tx.signature })),
      explorerButton(tx.signature, sample)),
    el('li', { class: 'note note--good' }, T.lesson));
}

/**
 * Badges: every badge there is, the earned ones first, with where it stands on the way to Solana (the server mints it, the
 * player needs no wallet). A minted one tells the story of its transaction; the page of verifyUrl checks the badges of
 * the address on Solana itself. A parent or teacher can have copies sent to their own wallet by its public address.
 */
export const badgesApp = () => {
  let view = null;
  let phone = null;
  let address = '';
  let invalid = false;
  let shown = null; // the transaction story on screen: { badgeId, tx }

  const card = (def, badge, sample) => {
    const T = CONFIG.ui.badges;
    const status = badge?.status ?? 'LOCKED';
    return el('li', { class: `quest badge-card badge-card--${status.toLowerCase()}` },
      el('div', { class: 'quest__head' }, icon('badge', 24), el('strong', {}, def.name), el('span', { class: 'chip-label' }, T.status[status])),
      el('p', {}, def.description),
      badge ? el('p', { class: 'field__hint' }, fmt(T.earnedAt, { date: when(badge.earnedAt) })) : null,
      badge?.signature ? el('div', { class: 'quest__actions' }, storyButton(badge.badgeId), explorerButton(badge.signature, sample)) : null);
  };

  const storyButton = (badgeId) => {
    const b = el('button', { type: 'button', class: 'ubtn ubtn--small ubtn--primary', 'data-focus-key': `story-${badgeId}` }, CONFIG.ui.badges.story);
    b.addEventListener('click', async () => {
      const tx = await phone.game.online.badgeTransaction(badgeId);
      if (tx && view) {
        shown = { badgeId, tx };
        render();
      }
    });
    return b;
  };

  /** Where the badges are, and the page that checks them on Solana itself. */
  const ownerLine = (book) => {
    const owner = book.earned.find((b) => b.owner)?.owner;
    if (!owner) return null;
    const T = CONFIG.ui.badges;
    const verify = book.verifyUrl ? el('a', { class: 'ubtn ubtn--small', href: `${book.verifyUrl}?address=${owner}&lang=${CONFIG.locale.current}`, target: '_blank', rel: 'noopener' }, T.verify) : null;
    return el('div', { class: 'field' }, el('span', { class: 'field__hint' }, T.address),
      el('code', { class: 'badge-address', tabindex: '0', 'data-focus-key': 'badge-address' }, owner), verify);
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
    const book = phone.game.online.stores.badges.get();
    const { defs, earned } = book;
    if (shown) {
      view.replaceChildren(el('h3', { class: 'sheet__subtitle' }, defs.find((d) => d.id === shown.badgeId)?.name ?? ''), story(shown.tx, book.sample));
      return;
    }
    if (!defs.length) {
      view.replaceChildren(el('p', {}, CONFIG.ui.phone.loading));
      return;
    }
    const byId = new Map(earned.map((b) => [b.badgeId, b]));
    // No address and no claim before the first badge: replaceChildren would write a null as text.
    view.replaceChildren(...[
      el('p', { class: 'field__hint' }, T.intro),
      el('h3', { class: 'sheet__subtitle' }, fmt(T.progress, { n: earned.length, total: defs.length })),
      ownerLine(book),
      el('ul', { class: 'quests' }, ...[...defs].sort((a, b) => byId.has(b.id) - byId.has(a.id)).map((d) => card(d, byId.get(d.id), book.sample))),
      earned.length ? claimForm(earned) : null,
    ].filter(Boolean));
  };

  return {
    id: 'badges',
    icon: 'badge',
    mount(node, p) {
      view = node;
      phone = p;
      shown = null;
      phone.game.online.refreshBadges();
      render();
    },
    update: () => render(),
    back() {
      if (!shown) return false;
      shown = null;
      render();
      return true;
    },
    unmount() {
      view = null;
    },
  };
};
