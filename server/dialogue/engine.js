// @ts-check
// The scenario engine: a scenario is a JSON state machine (shared/fixtures/README.md). Nodes have the NPC's line
// and/or a system line, then choices (`next`), an open question (`freeText` categories with keywords, `fallback`) or
// an `outcome`. The engine walks it; the provider only words lines and sorts free answers into categories.
import { SERVER_CONFIG } from '../config.js';
import { AppError } from '../plugins/errors.js';
import { newId } from '../lib/ids.js';
import { localize } from '../lib/text.js';
import { LOCALES } from '../../shared/src/constants.js';

/**
 * A stored line: a scripted one keeps where it came from (`src`: its node and part, or the choice), so it is worded
 * again in the reader's language; a line the model wrote stays in the language it was written in.
 * @typedef {import('../../shared/src/types.js').DialogueMessage & { src?: { node: string, part?: 'npc' | 'system', choice?: string } }} StoredMessage
 */
/** @typedef {{ nodeId: string, messages: StoredMessage[] }} DialogueState */
/** @typedef {{ outcomeKey: string, followUp: string | null } | null} DialogueEnd */

/** @param {{ provider: import('./DialogueProvider.js').DialogueProvider, clock: { iso: () => string } }} deps */
export function createEngine({ provider, clock }) {
  const message = (from, text, src = null) => ({ id: newId('msg'), from, text, createdAt: clock.iso(), ...(src ? { src } : {}) });

  /** Enters a node: its lines, then the end when it has an outcome. @returns {Promise<DialogueEnd>} */
  async function enter(state, scenario, nodeId, env) {
    const node = scenario.nodes[nodeId];
    state.nodeId = nodeId;
    if (node.system) state.messages.push(message('SYSTEM', localize(node.system, env.locale), { node: nodeId, part: 'system' }));
    if (node.npc) {
      const line = localize(node.npc, env.locale);
      const npcCtx = { npcName: localize(env.npc.name, env.locale), npcRole: localize(env.npc.role, env.locale), scenarioId: scenario.id, line, locale: env.locale };
      const reply = await provider.npcReply(npcCtx, state.messages);
      state.messages.push(message('NPC', reply, reply === line ? { node: nodeId, part: 'npc' } : null));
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
      state.messages.push(message('PLAYER', localize(choice.label, env.locale), { node: state.nodeId, choice: choiceId }));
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

    /**
     * A stored line as the contract's DialogueMessage in `locale`: scripted lines are worded again from their node.
     * @param {StoredMessage} stored @returns {import('../../shared/src/types.js').DialogueMessage}
     */
    worded({ src, ...m }, scenario, locale) {
      if (!src) return m;
      const node = scenario.nodes[src.node];
      const text = src.choice ? node?.choices?.find((c) => c.id === src.choice)?.label : node?.[src.part ?? 'npc'];
      return text ? { ...m, text: localize(text, locale) } : m;
    },

    /** What the player may do now. */
    pending(state, scenario, locale) {
      const node = scenario.nodes[state.nodeId];
      if (node.outcome) return { allowsFreeText: false };
      const choices = node.choices?.map((c) => ({ id: c.id, label: localize(c.label, locale) }));
      return { ...(choices?.length ? { pendingChoices: choices } : {}), allowsFreeText: !!node.freeText };
    },
  };
}
