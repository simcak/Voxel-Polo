// @ts-check
// Dialogues with NPCs: sessions of the scenario engine stored per player. The engine's async work (a provider may
// call a model) happens first; then one database transaction stores the step and settles the outcome.
import { AppError } from '../../plugins/errors.js';
import { assertNoRealData } from '../../dialogue/realDataGuard.js';
import { newId } from '../../lib/ids.js';
import { localize } from '../../lib/text.js';
import { createDialogueRepository } from './repository.js';

/** @typedef {import('../../../shared/src/types.js').DialogueSession} DialogueSession */

export function createDialogueService(ctx) {
  const { db, content, clock, engine, outcomes, bus } = ctx;
  const repo = createDialogueRepository(db);

  /** The scenario (and its NPC) a start request means. Gates may change it (a rotating LOGIC puzzle). */
  function resolve(player, { npcId, scenarioId }) {
    const npc = npcId ? content.index.npc.get(npcId) : null;
    if (npcId && !npc) throw new AppError('NOT_FOUND', `npc ${npcId}`);
    let id = scenarioId ?? npc?.scenarioId;
    for (const gate of ctx.dialogueGates) id = gate(player, npc, id) ?? id;
    const scenario = content.scenarios[id];
    if (!scenario) throw new AppError('NOT_FOUND', `scenario ${id}`);
    if (npc && scenario.npcId !== npc.id) throw new AppError('VALIDATION', 'the npc does not play this scenario');
    return { scenario, npc: content.index.npc.get(scenario.npcId) };
  }

  /** The session in its player's language (scripted lines are worded again, see engine.worded). @returns {DialogueSession} */
  function view(row) {
    const scenario = content.scenarios[row.scenario_id];
    const { locale } = ctx.players.get(row.player_id);
    const state = { nodeId: row.node_id, messages: JSON.parse(row.messages) };
    const messages = state.messages.map((m) => engine.worded(m, scenario, locale));
    const npcName = localize(content.index.npc.get(row.npc_id).name, locale);
    /** @type {DialogueSession} */
    const session = { id: row.id, npcId: row.npc_id, npcName, scenarioId: row.scenario_id, messages, allowsFreeText: false, status: row.status };
    if (row.status === 'ACTIVE') Object.assign(session, engine.pending(state, scenario, locale));
    if (row.outcome) session.outcome = JSON.parse(row.outcome);
    return session;
  }

  /** Stores a step; at an end pays the outcome (the first time only) and tells the other modules. */
  function store(player, row, state, end, fromNode) {
    const scenario = content.scenarios[row.scenario_id];
    const now = clock.iso();
    db.transaction(() => {
      let outcome = null;
      if (end) {
        const pays = repo.complete(player.id, scenario.id, end.outcomeKey, now);
        outcome = outcomes.settle(player, scenario.outcomes[end.outcomeKey], { pays });
      }
      const next = { ...row, node_id: state.nodeId, status: end ? 'FINISHED' : 'ACTIVE', messages: JSON.stringify(state.messages),
        outcome: outcome && JSON.stringify(outcome), updated_at: now };
      if (fromNode === null) repo.insert(next);
      else if (!repo.update({ ...next, from_node: fromNode })) throw new AppError('CONFLICT', 'the dialogue moved on');
      if (end) bus.emit('scenario:finished', { playerId: player.id, scenario, scenarioId: scenario.id, outcomeKey: end.outcomeKey, followUp: end.followUp });
    })();
    return view(repo.get(row.id, player.id));
  }

  function load(player, id) {
    const row = repo.get(id, player.id);
    if (!row) throw new AppError('NOT_FOUND', `dialogue ${id}`);
    if (row.status !== 'ACTIVE') throw new AppError('CONFLICT', 'the dialogue is over');
    const scenario = content.scenarios[row.scenario_id];
    return { row, scenario, state: { nodeId: row.node_id, messages: JSON.parse(row.messages) }, env: { locale: player.locale, npc: content.index.npc.get(row.npc_id) } };
  }

  /** Starts (or goes on with) the dialogue of an NPC or a scenario. */
  async function start(player, request) {
    const { scenario, npc } = resolve(player, request);
    const active = repo.active(player.id, scenario.id);
    if (active) return view(active);
    const { state, end } = await engine.start(scenario, { locale: player.locale, npc });
    const now = clock.iso();
    const row = { id: newId('dialogue'), player_id: player.id, npc_id: npc.id, scenario_id: scenario.id, node_id: state.nodeId,
      status: 'ACTIVE', messages: '[]', outcome: null, created_at: now, updated_at: now };
    return store(player, row, state, end, null);
  }

  return {
    start,

    /** The newest session of a scenario (the chat a phone message opened), or null. */
    latestId: (playerId, scenarioId) => repo.latest(playerId, scenarioId),

    /**
     * Ends the player's dialogue of a scenario at `nodeId` (reporting or ignoring the chat in the inbox), starting it
     * first when there was none yet. @returns {Promise<DialogueSession>} finished, with its outcome
     */
    async endAt(player, scenarioId, nodeId) {
      let active = repo.active(player.id, scenarioId);
      if (!active && repo.latest(player.id, scenarioId)) throw new AppError('CONFLICT', 'the dialogue is over');
      active ??= await start(player, { scenarioId });
      const { row, scenario, state, env } = load(player, active.id);
      const from = state.nodeId;
      const end = await engine.jump(state, scenario, nodeId, env);
      return store(player, row, state, end, from);
    },

    get(player, id) {
      const row = repo.get(id, player.id);
      if (!row) throw new AppError('NOT_FOUND', `dialogue ${id}`);
      return view(row);
    },

    async choose(player, id, choiceId) {
      const { row, scenario, state, env } = load(player, id);
      const from = state.nodeId;
      const end = await engine.choose(state, scenario, choiceId, env);
      return store(player, row, state, end, from);
    },

    async message(player, id, text) {
      assertNoRealData(text);
      const { row, scenario, state, env } = load(player, id);
      const from = state.nodeId;
      const end = await engine.answer(state, scenario, text, env);
      return store(player, row, state, end, from);
    },
  };
}
