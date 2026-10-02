// @ts-check
// The scenario engine: a scenario is a JSON state machine (shared/fixtures/README.md). Nodes have the NPC's line
// and/or a system line, then choices (`next`), an open question (`freeText` categories with keywords, `fallback`) or
// an `outcome`. The engine walks it; the provider only words lines and sorts free answers into categories.
import { SERVER_CONFIG } from '../config.js';
import { AppError } from '../plugins/errors.js';
import { newId } from '../lib/ids.js';
import { localize } from '../lib/text.js';
import { LOCALES } from '../../shared/src/constants.js';

/** @typedef {{ nodeId: string, messages: import('../../shared/src/types.js').DialogueMessage[] }} DialogueState */
/** @typedef {{ outcomeKey: string, followUp: string | null } | null} DialogueEnd */

/** @param {{ provider: import('./DialogueProvider.js').DialogueProvider, clock: { iso: () => string } }} deps */
export function createEngine({ provider, clock }) {
  const message = (from, text) => ({ id: newId('msg'), from, text, createdAt: clock.iso() });

  /** Enters a node: its lines, then the end when it has an outcome. @returns {Promise<DialogueEnd>} */
  async function enter(state, scenario, nodeId, env) {
    const node = scenario.nodes[nodeId];
    state.nodeId = nodeId;
    if (node.system) state.messages.push(message('SYSTEM', localize(node.system, env.locale)));
    if (node.npc) {
      const line = localize(node.npc, env.locale);
      const npcCtx = { npcName: localize(env.npc.name, env.locale), npcRole: localize(env.npc.role, env.locale), scenarioId: scenario.id, line, locale: env.locale };
      state.messages.push(message('NPC', await provider.npcReply(npcCtx, state.messages)));
    }
    return node.outcome ? { outcomeKey: node.outcome, followUp: node.followUp ?? null } : null;
  }

  return {
    /** A new dialogue at the start node. */
    async start(scenario, env) {
      /** @type {DialogueState} */
      const state = { nodeId: scenario.start, messages: [] };
      const end = await enter(state, scenario, scenario.start, env);
      return { state, end };
    },

    /** The player picked a choice of the current node. */
    async choose(state, scenario, choiceId, env) {
      const choice = scenario.nodes[state.nodeId].choices?.find((c) => c.id === choiceId);
      if (!choice) throw new AppError('VALIDATION', `no choice ${choiceId} at ${state.nodeId}`);
      state.messages.push(message('PLAYER', localize(choice.label, env.locale)));
      return enter(state, scenario, choice.next, env);
    },

    /** The player answered the open question of the current node (the text is already checked). */
    async answer(state, scenario, text, env) {
      const node = scenario.nodes[state.nodeId];
      if (!node.freeText) throw new AppError('CONFLICT', `no open question at ${state.nodeId}`);
      state.messages.push(message('PLAYER', text));
      const question = {
        prompt: localize(node.npc, env.locale),
        // Keywords of every language: a player may answer in the other one.
        categories: node.freeText.categories.map((c) => ({ id: c.id, keywords: LOCALES.flatMap((l) => c.keywords[l] ?? []) })),
        locale: env.locale,
      };
      const { categoryId, confidence } = await provider.classifyAnswer(question, text);
      const category = node.freeText.categories.find((c) => c.id === categoryId);
      const next = category && confidence >= SERVER_CONFIG.dialogue.minConfidence ? category.next : node.freeText.fallback;
      return enter(state, scenario, next, env);
    },

    /** Goes straight to a node: something outside the dialogue ended it (an inbox action on its chat). */
    jump: (state, scenario, nodeId, env) => enter(state, scenario, nodeId, env),

    /** What the player may do now. */
    pending(state, scenario, locale) {
      const node = scenario.nodes[state.nodeId];
      if (node.outcome) return { allowsFreeText: false };
      const choices = node.choices?.map((c) => ({ id: c.id, label: localize(c.label, locale) }));
      return { ...(choices?.length ? { pendingChoices: choices } : {}), allowsFreeText: !!node.freeText };
    },
  };
}
