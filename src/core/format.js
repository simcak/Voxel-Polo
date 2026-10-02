// Pure text formatting (no DOM): placeholders, coins, percentages, durations. Used by the UI, the mock and the tests.

/** Replaces {name} placeholders. */
export const fmt = (template, vars = {}) => String(template ?? '').replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ''));

const numberFormats = new Map();
const numberFormat = (locale, digits) => {
  const key = `${locale}|${digits}`;
  if (!numberFormats.has(key)) numberFormats.set(key, new Intl.NumberFormat(locale, { maximumFractionDigits: digits, minimumFractionDigits: 0 }));
  return numberFormats.get(key);
};

/** 1 234 (cs) or 1,234 (en): a whole number of coins, rounded as the server sent it. */
export const formatNumber = (n, locale, digits = 0) => numberFormat(locale, digits).format(n);

/** +170 / −800 / 0: a change of coins with its sign (a real minus sign). */
export const formatSigned = (n, locale) => (n > 0 ? `+${formatNumber(n, locale)}` : n < 0 ? `−${formatNumber(-n, locale)}` : formatNumber(0, locale));

/** 21 % (cs) or 21% (en) from a fraction. */
export const formatPercent = (fraction, locale, digits = 1) => {
  const n = formatNumber(Math.round(fraction * 1000) / 10, locale, digits);
  return locale === 'cs' ? `${n} %` : `${n}%`;
};

/** The parts of a price breakdown as display strings (base, VAT, fees, total) with the VAT rate. */
export function formatBreakdown(price, locale) {
  return {
    base: formatNumber(price.basePrice, locale),
    vatRate: formatPercent(price.vatRate, locale, 0),
    vat: formatNumber(price.vatAmount, locale),
    fees: formatNumber(price.fees, locale),
    total: formatNumber(price.total, locale),
  };
}

/** h:mm:ss or m:ss until a moment, never negative. */
export function formatCountdown(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
}

/** 12.3 s: a time in milliseconds as seconds with tenths. */
export const formatSeconds = (ms, locale) => formatNumber(Math.round(ms / 100) / 10, locale, 1);
