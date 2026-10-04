// @ts-check
// When a badge is earned: its trigger (shared/fixtures/badges.json) names an event and the fields the event must
// match, each equal or one of a list. The server and the mocks of the game decide the same way.

/**
 * @param {{ event: string, match?: Record<string, unknown> }} trigger
 * @param {string} event
 * @param {Record<string, unknown>} payload
 */
export function triggers(trigger, event, payload) {
  return trigger.event === event && Object.entries(trigger.match ?? {})
    .every(([k, v]) => (Array.isArray(v) ? v.includes(payload[k]) : payload[k] === v));
}
