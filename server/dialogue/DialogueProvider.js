// @ts-check
// What talks for NPCs. A provider only (a) words an NPC's line in its role and (b) sorts a free answer of the player
// into the categories the scenario defines. Rewards, penalties and where a scenario goes are always decided by the
// scenario engine from the category, never by the text of a model.

/** @typedef {import('../../shared/src/types.js').DialogueMessage} DialogueMessage */
/**
 * @typedef {object} NpcContext
 * @property {string} npcName
 * @property {string} npcRole
 * @property {string} scenarioId
 * @property {string} line      the scripted line of this node (what must be said, numbers included)
 * @property {'cs' | 'en'} locale
 */
/**
 * @typedef {object} OpenQuestion
 * @property {string} prompt   what the NPC asked
 * @property {{ id: string, keywords: string[] }[]} categories
 * @property {'cs' | 'en'} locale
 */
/**
 * @typedef {{ npcReply(ctx: NpcContext, history: DialogueMessage[]): Promise<string>,
 *   classifyAnswer(question: OpenQuestion, answer: string): Promise<{ categoryId: string, confidence: number }> }} DialogueProvider
 */

export {};
