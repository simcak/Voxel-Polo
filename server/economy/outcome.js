// @ts-check
// DecisionOutcome: after every educational decision the player sees what happened and why, the coins before and
// after tax and what the other paths would have brought (alternativePaths, precomputed in the content). Content
// outcomes are paid here through the ledger; taxes are always computed by pricing, never taken from the content.
// Every settled decision goes on the bus (outcome:settled): badges are earned by what was learned.
import { fill, localize } from '../lib/text.js';

/** @typedef {import('../../shared/src/types.js').DecisionOutcome} DecisionOutcome */
/** @typedef {{ coinsDelta: number, grossAmount?: number, taxAmount?: number, netAmount?: number }} Money */

export function createOutcomes(ctx) {
  const { ledger, players } = ctx;

  /**
   * A content outcome (scenario, inbox action, lesson) as DecisionOutcome in `locale`.
   * @param {Money} money @returns {DecisionOutcome}
   */
  function present(def, locale, money, values = {}, note = '') {
    const explanation = fill(localize(def.explanation, locale), values);
    /** @type {DecisionOutcome} */
    const out = {
      coinsDelta: money.coinsDelta,
      verdict: def.verdict,
      lessonId: def.lessonId,
      title: fill(localize(def.title, locale), values),
      explanation: note ? `${explanation} ${note}` : explanation,
      alternativePaths: (def.alternativePaths ?? []).map((a) => ({
        choiceLabel: localize(a.choiceLabel, locale),
        outcomeSummary: localize(a.outcomeSummary, locale),
        coinsDelta: a.coinsDelta,
      })),
    };
    if (money.grossAmount !== undefined) {
      Object.assign(out, { grossAmount: money.grossAmount, taxAmount: money.taxAmount, netAmount: money.netAmount });
    }
    return out;
  }

  return {
    present,

    /**
     * Pays (or charges) a content outcome and explains it. A taxed reward (grossAmount) is income: its tax is
     * withheld or owed (ctx.payIncome). A loss never takes more than the player has. `pays: false` (a story played
     * again): explained, no coins.
     */
    settle(player, def, { pays = true, values = {} } = {}) {
      ctx.bus.emit('outcome:settled', { playerId: player.id, lessonId: def.lessonId, verdict: def.verdict });
      const locale = player.locale;
      if (!pays) {
        const wouldPay = !!(def.grossAmount || def.coinsDelta);
        return present(def, locale, { coinsDelta: 0 }, values, wouldPay ? localize(ctx.texts.dialogue.replayNote, locale) : '');
      }
      const description = ctx.describe(def.title, locale, values);
      if (def.grossAmount) {
        const r = ctx.payIncome(player.id, { gross: def.grossAmount, reasonCode: def.reasonCode, description });
        return present(def, locale, { coinsDelta: r.transaction.amount, grossAmount: r.gross, taxAmount: r.tax, netAmount: r.net }, values);
      }
      let delta = def.coinsDelta ?? 0;
      if (delta < 0) delta = -Math.min(-delta, Math.max(0, players.get(player.id).coins));
      if (delta !== 0) ledger.apply(player.id, { amount: delta, reasonCode: def.reasonCode, description });
      return present(def, locale, { coinsDelta: delta }, values);
    },

    /** A lesson of lessons.json for a coin change made elsewhere (a purchase, a loan…). */
    lesson(key, locale, money, values = {}) {
      return present(ctx.content.lessons[key], locale, money, values);
    },
  };
}
