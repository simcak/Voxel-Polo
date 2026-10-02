// @ts-check
// A model with the scripted dialogue behind it: when the model fails, times out (config.dialogue.timeoutMs), is
// unsure (below config.dialogue.minConfidence) or writes a line safety.js refuses, the scripted provider answers.
// Where the scenario goes is still decided by the engine from the category.
import { SERVER_CONFIG } from '../config.js';
import { lineProblem } from './safety.js';

export class ResilientProvider {
  /**
   * @param {import('./DialogueProvider.js').DialogueProvider} primary
   * @param {import('./DialogueProvider.js').DialogueProvider} fallback
   * @param {{ texts: any, log?: { warn: Function } }} o
   */
  constructor(primary, fallback, { texts, log }) {
    this.primary = primary;
    this.fallback = fallback;
    this.texts = texts;
    this.log = log;
  }

  async npcReply(ctx, history) {
    try {
      const line = await this.primary.npcReply(ctx, history);
      const problem = lineProblem(line, ctx.line, this.texts.safety);
      if (!problem) return line.trim();
      this.log?.warn({ problem, scenarioId: ctx.scenarioId }, 'SLM line refused');
    } catch (error) {
      this.log?.warn({ err: String(error) }, 'SLM unavailable');
    }
    return this.fallback.npcReply(ctx, history);
  }

  async classifyAnswer(question, answer) {
    try {
      const r = await this.primary.classifyAnswer(question, answer);
      if (question.categories.some((c) => c.id === r.categoryId) && r.confidence >= SERVER_CONFIG.dialogue.minConfidence) return r;
    } catch (error) {
      this.log?.warn({ err: String(error) }, 'SLM unavailable');
    }
    return this.fallback.classifyAnswer(question, answer);
  }
}
