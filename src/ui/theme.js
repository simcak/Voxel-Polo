import { CONFIG } from '../config.js';

/** Pushes palette and fonts from CONFIG into CSS variables, so the HUD follows config.js too. */
export function applyTheme(root = document.documentElement) {
  const P = CONFIG.palette;
  const vars = {
    '--ink': P.ink,
    '--ink-soft': P.inkSoft,
    '--paper': P.paper,
    '--paper-shade': P.paperShade,
    '--accent': P.accent,
    '--danger': P.danger,
    '--comet': P.comet,
    '--beacon': P.beacon,
    '--highlight': P.highlight,
    '--missile': P.missileTip,
    '--sky-top': P.skyTop,
    '--sky-horizon': P.skyHorizon,
    '--font-display': CONFIG.ui.fontDisplay,
    '--font-body': CONFIG.ui.fontBody,
    '--font-code': CONFIG.ui.fontCode,
    '--wood': P.wood,
  };
  for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v);
}
