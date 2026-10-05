// @ts-check
// Which message of the inbox comes next and with what numbers: one function for the server and the mocks.
// A type of message (shared/fixtures/inbox.json) has variants (sender, subject, body) and `vars`, numbers rolled for
// each message, filled into `{name}` in its texts; an amount of an outcome may name one ("fee", "-fee").

/** @typedef {{ min: number, max: number, step?: number, plain?: boolean }} InboxVar */
/** @typedef {{ id: string, isScam: boolean, variants: { id: string }[], vars?: Record<string, InboxVar> }} InboxType */
/** @typedef {{ typeId: string, variantId: string }} InboxPick */

/** One of `list` with the lowest `count`, ties by `rnd`. @template T @param {T[]} list @param {(x: T) => number} count @param {() => number} rnd */
function fewest(list, count, rnd) {
  const min = Math.min(...list.map(count));
  const best = list.filter((x) => count(x) === min);
  return best[Math.floor(rnd() * best.length)];
}

/**
 * The next message of a player who has had `history` (oldest first). Scams and genuine messages keep `scamShare`
 * (within one message, chance decides); on that side the type seen least often (not the previous one, when there is
 * another); of it a variant not seen yet (once all were, any but the last one).
 * @param {InboxType[]} types @param {InboxPick[]} history @param {() => number} rnd @param {number} scamShare
 * @returns {InboxPick | null}
 */
export function nextPick(types, history, rnd, scamShare) {
  const byId = new Map(types.map((t) => [t.id, t]));
  const seen = history.filter((h) => byId.has(h.typeId));
  const scams = seen.filter((h) => byId.get(h.typeId)?.isScam).length;
  const deficit = scamShare * seen.length - scams;
  const wantScam = Math.abs(deficit) < 1 ? rnd() < scamShare : deficit > 0;
  const side = types.filter((t) => t.isScam === wantScam && t.variants.length);
  const pool = side.length ? side : types.filter((t) => t.variants.length);
  if (!pool.length) return null;
  const last = seen.at(-1)?.typeId;
  const fresh = pool.length > 1 ? pool.filter((t) => t.id !== last) : pool;
  const type = fewest(fresh, (t) => seen.filter((h) => h.typeId === t.id).length, rnd);
  const had = seen.filter((h) => h.typeId === type.id).map((h) => h.variantId);
  let options = type.variants.filter((v) => !had.includes(v.id));
  if (!options.length) options = type.variants.length > 1 ? type.variants.filter((v) => v.id !== had.at(-1)) : type.variants;
  return { typeId: type.id, variantId: options[Math.floor(rnd() * options.length)].id };
}

/** A value for each var: from min to max by step. `() => 0` gives the minimums. @param {Record<string, InboxVar> | undefined} vars @param {() => number} rnd */
export function rollValues(vars = {}, rnd) {
  return Object.fromEntries(Object.entries(vars).map(([name, { min, max, step = 1 }]) => {
    const steps = Math.floor((max - min) / step);
    return [name, min + Math.min(steps, Math.floor(rnd() * (steps + 1))) * step];
  }));
}

/** An amount of the content: a number, or the name of a var ("fee", "-fee"). @param {number | string} x @param {Record<string, number>} values */
export function amount(x, values) {
  if (typeof x !== 'string') return x;
  return x.startsWith('-') ? -values[x.slice(1)] : values[x];
}

/** The var an amount names, or null for a plain number. @param {number | string} x */
export const amountVar = (x) => (typeof x === 'string' ? x.replace(/^-/, '') : null);

/** An outcome of the content with its amounts as numbers. @template {Record<string, any>} T @param {T} def @param {Record<string, number>} values @returns {T} */
export function withAmounts(def, values) {
  const out = /** @type {any} */ ({ ...def });
  for (const key of ['coinsDelta', 'grossAmount']) if (key in out) out[key] = amount(out[key], values);
  if (def.alternativePaths) out.alternativePaths = def.alternativePaths.map((/** @type {any} */ a) => ({ ...a, coinsDelta: amount(a.coinsDelta, values) }));
  return out;
}

/** The values as text in `locale` (a plain var without thousands separators). @param {Record<string, InboxVar> | undefined} vars @param {Record<string, number> | undefined} values @param {string} locale */
export function valueTexts(vars = {}, values = {}, locale) {
  return Object.fromEntries(Object.entries(values).map(([name, v]) => [name, new Intl.NumberFormat(locale, { useGrouping: !vars[name]?.plain }).format(v)]));
}

/** The `{name}` placeholders of a text. @param {string} text */
export const placeholders = (text) => [...String(text).matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
