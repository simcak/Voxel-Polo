const isPlain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/**
 * Lays a text tree (src/texts/*.js) over CONFIG: strings replace strings, objects merge key by key, arrays of objects
 * merge entry by entry (in the order of the config), any other array (words, paragraphs, table rows) is replaced.
 * It works in place, so modules that keep a CONFIG object (`const TX = CONFIG.ui.texts`) see the new language too.
 * Pure: no DOM, runs on the server as well.
 */
export function applyTexts(target, texts) {
  for (const [key, value] of Object.entries(texts)) {
    const current = target[key];
    if (Array.isArray(value)) {
      if (Array.isArray(current) && value.every(isPlain) && current.every(isPlain)) value.forEach((v, i) => current[i] && applyTexts(current[i], v));
      else target[key] = value.slice();
    } else if (isPlain(value)) {
      if (!isPlain(current)) target[key] = {};
      applyTexts(target[key], value);
    } else {
      target[key] = value;
    }
  }
  return target;
}
