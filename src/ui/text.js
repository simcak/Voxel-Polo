import { CONFIG } from '../config.js';

const KEY_NAMES = {
  Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'Shift', Escape: 'Esc', Enter: 'Enter', Tab: 'Tab',
  ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓',
};

export const keyLabel = (code) => KEY_NAMES[code] ?? code.replace(/^(Key|Digit)/, '');

const MOUSE_BUTTONS = ['LMB', 'MMB', 'RMB'];
const MOUSE_ROWS = {
  'mouse:move': () => 'Mouse',
  'mouse:left': () => 'LMB',
  'mouse:right': () => CONFIG.controls.freeLookButtons.map((b) => MOUSE_BUTTONS[b]).filter(Boolean).join(' / '),
};

/** "Q" or "C / X" for an action name from CONFIG.controls.keys (or a 'mouse:*' row). */
export const keysFor = (action) =>
  MOUSE_ROWS[action]?.() ?? [...new Set((CONFIG.controls.keys[action] ?? []).map(keyLabel))].join(' / ');

/** Replaces {name} placeholders. */
export const fmt = (template, vars = {}) => template.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ''));

export function clock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export const teamName = (id) => CONFIG.teams[id]?.name ?? id;

/** Values available to every hint template. */
export const hintKeys = () => ({
  action: `LMB / ${keysFor('action')}`,
  typePass: keysFor('typePass'),
  look: [MOUSE_BUTTONS[CONFIG.controls.freeLookButtons[0]], keysFor('freeLook')].filter(Boolean).join(' / '),
  dives: ['rollLeft', 'rollRight', 'backflip', 'corkscrew'].map(keysFor).join(' '),
});

/** Values for the role guides and the controls table: the hint keys, more keys and numbers from the config. */
export const guideVars = () => {
  const [role1, role2] = CONFIG.rules.afterGlint.roles.map((id) => CONFIG.roles[id]?.name ?? id);
  return {
    ...hintKeys(),
    ...Object.fromEntries(['up', 'down', 'boost', 'pickRole1', 'pickRole2'].map((k) => [k, keysFor(k)])),
    role1,
    role2,
    window: CONFIG.stingerCatch.window,
    ideal: CONFIG.stingerCatch.ideal,
    secure: CONFIG.rules.possession.secure,
    hold: CONFIG.roles.warden.holdTime,
    spawn: CONFIG.match.glintSpawnAfter,
    glintPoints: CONFIG.match.glintPoints,
    target: CONFIG.match.targetScore,
  };
};

/** Small DOM helper: el('div', { class: 'x' }, 'text', child). */
export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') node.className = v;
    else if (k === 'style') for (const [prop, value] of Object.entries(v)) node.style.setProperty(prop.startsWith('--') ? prop : prop.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`), value);
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v);
  }
  for (const c of children) if (c != null) node.append(c);
  return node;
}
