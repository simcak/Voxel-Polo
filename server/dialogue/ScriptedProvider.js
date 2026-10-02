// @ts-check
// The default provider: deterministic. NPC lines come from the scenario, free answers are sorted by keywords
// (lower case without diacritics, matched as substrings; shared/fixtures/README.md).
import { normalize } from '../lib/text.js';

const MATCH = 1;      // confidence of a keyword match
const NO_MATCH = 0;

/** @typedef {import('./DialogueProvider.js').DialogueProvider} DialogueProvider */

/** @implements {DialogueProvider} */
export class ScriptedProvider {
  async npcReply(ctx) {
    return ctx.line;
  }

  async classifyAnswer(question, answer) {
    const text = normalize(answer);
    for (const c of question.categories) {
      if (c.keywords.some((k) => text.includes(normalize(k)))) return { categoryId: c.id, confidence: MATCH };
    }
    return { categoryId: '', confidence: NO_MATCH };
  }
}
