// Pure text formatting (no DOM): placeholders, numbers and percentages in the player's language.

/** Replaces {name} placeholders. */
export const fmt = (template, vars = {}) => String(template ?? '').replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ''));

const numberFormats = new Map();
const numberFormat = (locale, digits) => {
  const key = `${locale}|${digits}`;
  if (!numberFormats.has(key)) numberFormats.set(key, new Intl.NumberFormat(locale, { maximumFractionDigits: digits, minimumFractionDigits: 0 }));
  return numberFormats.get(key);
};

/** 1 234 (cs) or 1,234 (en). */
export const formatNumber = (n, locale, digits = 0) => numberFormat(locale, digits).format(n);

/** 21 % (cs) or 21% (en) from a fraction. */
export const formatPercent = (fraction, locale, digits = 1) => {
  const n = formatNumber(Math.round(fraction * 1000) / 10, locale, digits);
  return locale === 'cs' ? `${n} %` : `${n}%`;
};
