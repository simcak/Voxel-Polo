// @ts-check
// The time of the server. Services ask the clock instead of Date.now(), so tests can move time forward.

const HOUR_MS = 3600e3;
const MINUTE_MS = 60e3;
const SECOND_MS = 1e3;

export function createClock(start = null) {
  let offset = start === null ? 0 : start - Date.now();
  return {
    /** ms */
    now: () => Date.now() + offset,
    iso: (ms = Date.now() + offset) => new Date(ms).toISOString(),
    /** Tests: moves the clock forward. */
    advance(ms) {
      offset += ms;
    },
  };
}

export const hours = (/** @type {number} */ h) => h * HOUR_MS;
export const minutes = (/** @type {number} */ m) => m * MINUTE_MS;
export const seconds = (/** @type {number} */ s) => s * SECOND_MS;
export const ms = (/** @type {string} */ iso) => Date.parse(iso);
