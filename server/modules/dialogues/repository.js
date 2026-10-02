// @ts-check
export function createDialogueRepository(db) {
  const q = {
    get: db.prepare('SELECT * FROM dialogue_sessions WHERE id = ? AND player_id = ?'),
    active: db.prepare("SELECT * FROM dialogue_sessions WHERE player_id = ? AND scenario_id = ? AND status = 'ACTIVE' ORDER BY created_at DESC LIMIT 1"),
    latest: db.prepare('SELECT id FROM dialogue_sessions WHERE player_id = ? AND scenario_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 1').pluck(),
    insert: db.prepare(`INSERT INTO dialogue_sessions (id, player_id, npc_id, scenario_id, node_id, status, messages, outcome,
      created_at, updated_at) VALUES (@id, @player_id, @npc_id, @scenario_id, @node_id, @status, @messages, @outcome, @created_at, @updated_at)`),
    // Optimistic: only the state the change was made from may be replaced (two requests at once: one wins).
    update: db.prepare(`UPDATE dialogue_sessions SET node_id = @node_id, status = @status, messages = @messages, outcome = @outcome,
      updated_at = @updated_at WHERE id = @id AND node_id = @from_node AND status = 'ACTIVE'`),
    complete: db.prepare('INSERT OR IGNORE INTO scenario_completions (player_id, scenario_id, outcome_key, completed_at) VALUES (?, ?, ?, ?)'),
  };
  return {
    get: (id, playerId) => q.get.get(id, playerId) ?? null,
    active: (playerId, scenarioId) => q.active.get(playerId, scenarioId) ?? null,
    /** The id of the player's newest session of a scenario (active or finished). */
    latest: (playerId, scenarioId) => q.latest.get(playerId, scenarioId) ?? null,
    insert: (row) => q.insert.run(row),
    update: (row) => q.update.run(row).changes === 1,
    /** True the first time a player finishes a scenario (only then it pays). */
    complete: (playerId, scenarioId, outcomeKey, at) => q.complete.run(playerId, scenarioId, outcomeKey, at).changes === 1,
  };
}
