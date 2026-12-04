import { CONFIG } from '../config.js';

const KEYS = CONFIG.ui.keys;

/** A text of CONFIG.ui by its dotted path ('menu.solo'), or '' when there is none. */
export const uiText = (path) => path.split('.').reduce((o, k) => o?.[k], CONFIG.ui) ?? '';

export const keyLabel = (code) => (typeof KEYS[code] === 'string' ? KEYS[code] : code.replace(/^(Key|Digit)/, ''));

const MOUSE_ROWS = {
  'mouse:move': () => KEYS.mouse,
  'mouse:left': () => KEYS.buttons[0],
  'mouse:right': () => CONFIG.controls.freeLookButtons.map((b) => KEYS.buttons[b]).filter(Boolean).join(' / '),
};

/** "Q" or "C / X" for an action name from CONFIG.controls.keys (or a 'mouse:*' row). */
export const keysFor = (action) =>
  MOUSE_ROWS[action]?.() ?? [...new Set((CONFIG.controls.keys[action] ?? []).map(keyLabel))].join(' / ');

export { fmt } from '../core/format.js';

export function clock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export const teamName = (id) => CONFIG.teams[id]?.name ?? id;

/** The keys of the Warden's axes (roles.warden.axes): [backwards, forwards] of one axis. */
const wardenKeys = (axis) => (CONFIG.roles.warden?.axes ?? CONFIG.controls.axes)[axis].map(keysFor);

/** Values available to every hint template. */
export const hintKeys = () => ({
  action: `${KEYS.buttons[0]} / ${keysFor('action')}`,
  typePass: keysFor('typePass'),
  look: [KEYS.buttons[CONFIG.controls.freeLookButtons[0]], keysFor('freeLook')].filter(Boolean).join(' / '),
  dives: ['rollLeft', 'rollRight', 'backflip', 'corkscrew'].map(keysFor).join(' '),
  pause: keysFor('pause'),
  wardenUp: wardenKeys('lift')[1],
  wardenDown: wardenKeys('lift')[0],
  wardenLeft: wardenKeys('strafe')[0],
  wardenRight: wardenKeys('strafe')[1],
  wardenOut: wardenKeys('throttle')[1],
  wardenIn: wardenKeys('throttle')[0],
});

/** Values for the role guides and the controls table: the hint keys, more keys and numbers from the config. */
export const guideVars = () => ({
  ...hintKeys(),
  ...Object.fromEntries(['up', 'down', 'boost'].map((k) => [k, keysFor(k)])),
  secure: CONFIG.rules.possession.secure,
  hold: CONFIG.roles.warden.holdTime,
  max: CONFIG.missiles.max,
  target: CONFIG.match.targetScore,
});

/**
 * The size of `node` in CSS pixels ({ w, h }), kept up to date by a ResizeObserver: reading clientWidth every frame
 * after writing styles would make the browser lay the page out again each time.
 */
export function trackSize(node) {
  const size = { w: node.clientWidth, h: node.clientHeight };
  new ResizeObserver(([entry]) => {
    size.w = entry.contentRect.width;
    size.h = entry.contentRect.height;
  }).observe(node);
  return size;
}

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
