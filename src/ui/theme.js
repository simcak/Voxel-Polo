import { CONFIG } from '../config.js';

const kebab = (key) => key.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
const darkQuery = () => (typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null);
let following = null;            // the settings whose 'auto' theme follows the system

/** 'light' or 'dark' for a theme setting ('auto' follows the system). */
export const resolveTheme = (theme) => (theme === 'auto' ? (darkQuery()?.matches ? 'dark' : 'light') : theme);

/**
 * Pushes palette and fonts from CONFIG into CSS variables, so the HUD follows config.js too. The reading panels get
 * the light or dark colours (palette.light / palette.dark as --ui-*) and the font sizes times the player's scale.
 */
export function applyTheme(settings, root = document.documentElement) {
  const P = CONFIG.palette;
  const UI = CONFIG.ui;
  const vars = {
    '--ink': P.ink,
    '--ink-soft': P.inkSoft,
    '--paper': P.paper,
    '--paper-shade': P.paperShade,
    '--accent': P.accent,
    '--danger': P.danger,
    '--alert': P.alert,
    '--comet': P.comet,
    '--beacon': P.beacon,
    '--highlight': P.highlight,
    '--missile': P.missileTip,
    '--sky-top': P.skyTop,
    '--sky-horizon': P.skyHorizon,
    '--font-display': UI.fontDisplay,
    '--font-body': UI.fontBody,
    '--font-code': UI.fontCode,
    '--font-read': UI.fontRead,
    '--wood': P.wood,
  };
  for (const [k, px] of Object.entries(UI.fontSize)) vars[`--fs-${kebab(k)}`] = `${px * settings.fontScale}px`;
  const theme = resolveTheme(settings.theme);
  for (const [k, v] of Object.entries(P[theme])) vars[`--ui-${kebab(k)}`] = v;
  for (const [k, v] of Object.entries(P.device)) vars[`--device-${kebab(k)}`] = v;
  for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v);
  root.dataset.theme = theme;
  if (!following) darkQuery()?.addEventListener('change', () => following.theme === 'auto' && applyTheme(following, root));
  following = settings;
}
