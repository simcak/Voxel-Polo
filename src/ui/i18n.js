import { CONFIG } from '../config.js';
import { uiText } from './text.js';

// data-text-* attribute (dataset key) → the attribute it fills.
const ATTRIBUTES = { textAria: 'aria-label', textTitle: 'title', textPlaceholder: 'placeholder' };
const attributeName = (key) => `data-${key.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)}`;

/**
 * Fills the static texts of the page in the player's language: data-text="menu.solo" sets the content,
 * data-text-aria / data-text-title / data-text-placeholder set those attributes (paths under CONFIG.ui).
 */
export function applyDomTexts(root = document) {
  document.documentElement.lang = CONFIG.locale.current;
  document.title = CONFIG.meta.title;
  for (const node of root.querySelectorAll('[data-text]')) node.textContent = uiText(node.dataset.text);
  for (const [key, attribute] of Object.entries(ATTRIBUTES)) {
    for (const node of root.querySelectorAll(`[${attributeName(key)}]`)) node.setAttribute(attribute, uiText(node.dataset[key]));
  }
}
