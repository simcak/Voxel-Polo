// Text the player reads must stand out from what it is written on: WCAG AA (4.5:1) for every text/background pair the
// styles use, in both themes of the reading panels and on the HUD (styles/game.css, variables from src/ui/theme.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../config.js';

const AA = 4.5;
const P = CONFIG.palette;

/** Relative luminance of a #rgb or #rrggbb colour (WCAG 2.x). */
function luminance(colour) {
  const hex = colour.length === 4 ? `#${[...colour.slice(1)].map((c) => c + c).join('')}` : colour;
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

/** [text, background] keys of palette.light / palette.dark (--ui-*). */
const PANEL_PAIRS = [
  ['text', 'surface'], ['textSoft', 'surface'], ['text', 'surfaceAlt'], ['textSoft', 'surfaceAlt'],
  ['link', 'surface'], ['link', 'surfaceAlt'], ['good', 'surface'], ['bad', 'surface'], ['warning', 'surface'],
  ['neutral', 'surface'], ['onAccent', 'accent'], ['onBad', 'bad'],
];
/** [text, background] keys of the palette used by the HUD and the menus (the same in both themes). */
const HUD_PAIRS = [['ink', 'paper'], ['paper', 'ink'], ['inkSoft', 'paper'], ['ink', 'paperShade'], ['ink', 'accent'], ['paper', 'alert']];
const DEVICE_PAIRS = [['onDark', 'screen'], ['onDark', 'live']];

const check = (colours, pairs, where) => {
  for (const [text, background] of pairs) {
    const ratio = contrast(colours[text], colours[background]);
    assert.ok(ratio >= AA, `${where}: ${text} on ${background} is ${ratio.toFixed(2)}:1`);
  }
};

test('the reading panels pass WCAG AA in both themes', () => {
  for (const theme of CONFIG.ui.themes.list.filter((t) => P[t])) check(P[theme], PANEL_PAIRS, theme);
});

test('the HUD, the menus and the phone pass WCAG AA', () => {
  check(P, HUD_PAIRS, 'hud');
  check(P.device, DEVICE_PAIRS, 'device');
});
