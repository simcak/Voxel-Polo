import { CONFIG } from '../config.js';
import { NICKNAME } from '../../shared/src/constants.js';
import { detectRealData } from '../../shared/src/realData.js';
import { pixelIcon } from './icons.js';
import { el, fmt } from './text.js';

const T = () => CONFIG.ui.login;

/** What real personal data a text seems to hold, in words ("a phone number, an e-mail"), or ''. */
export const realDataKinds = (text) => detectRealData(text).kinds.map((k) => T().kinds[k]).join(', ');

/** The warning when free text looks like real personal data (the server refuses it anyway). */
export function realDataWarning(text) {
  const kinds = realDataKinds(text);
  return kinds ? fmt(T().realData, { kinds }) : '';
}

/**
 * Guest login: a made-up nickname and the language, nothing real (docs/CLAUDE.md §3). Warns while typing what looks
 * like real data; the server decides. `onDone(locale)` after a successful login.
 */
export function loginForm(game, onDone) {
  const settings = game.settings;
  const id = `login-${Math.random().toString(36).slice(2, 8)}`;
  const input = el('input', {
    type: 'text', id: `${id}-name`, class: 'field__input', autocomplete: 'off', spellcheck: 'false', required: '',
    minlength: String(NICKNAME.minLength), maxlength: String(NICKNAME.maxLength), 'aria-describedby': `${id}-hint ${id}-warn`, 'data-autofocus': '',
  });
  input.value = settings.name !== CONFIG.ui.defaultName ? settings.name : '';
  const warning = el('p', { class: 'note note--warning', id: `${id}-warn`, role: 'status', hidden: '' });
  const error = el('p', { class: 'note note--bad', role: 'alert', hidden: '' });
  let locale = settings.locale;
  const languages = el('div', { class: 'segmented', role: 'radiogroup', 'aria-label': T().language });
  const langButtons = CONFIG.locale.available.map((code) => {
    const b = el('button', { type: 'button', class: 'segmented__item', role: 'radio', 'aria-checked': String(code === locale) }, T().languages[code]);
    b.addEventListener('click', () => {
      locale = code;
      langButtons.forEach((x, i) => x.setAttribute('aria-checked', String(CONFIG.locale.available[i] === code)));
    });
    return b;
  });
  languages.append(...langButtons);
  const submit = el('button', { type: 'submit', class: 'ubtn ubtn--primary' }, T().submit);
  const show = (node, text) => {
    node.hidden = !text;
    node.replaceChildren(...(text ? [el('span', { class: 'note__icon', 'aria-hidden': 'true' }), text] : []));
    if (text) node.firstChild.innerHTML = pixelIcon(node === error ? 'bad' : 'warning', 16);
  };
  input.addEventListener('input', () => show(warning, realDataWarning(input.value)));

  const form = el('form', { class: 'login', novalidate: '' },
    el('div', { class: 'field' },
      el('label', { class: 'field__label', for: `${id}-name` }, T().nickname),
      input,
      el('p', { class: 'field__hint', id: `${id}-hint` }, T().nicknameHint),
      warning),
    el('div', { class: 'field' }, el('span', { class: 'field__label' }, T().language), languages),
    error,
    submit);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const nickname = input.value.trim();
    const errors = T().errors;
    if (nickname.length < NICKNAME.minLength || nickname.length > NICKNAME.maxLength) {
      show(error, fmt(errors.VALIDATION, { min: NICKNAME.minLength, max: NICKNAME.maxLength }));
      input.focus();
      return;
    }
    submit.disabled = true;
    submit.textContent = T().working;
    show(error, '');
    try {
      await game.online.login(nickname, locale);
      settings.name = nickname;
      onDone(locale);
    } catch (err) {
      show(error, fmt(errors[err.code] ?? errors.INTERNAL, { min: NICKNAME.minLength, max: NICKNAME.maxLength }));
    } finally {
      submit.disabled = false;
      submit.textContent = T().submit;
    }
  });
  return form;
}
