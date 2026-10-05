// @ts-check
export function createInboxRepository(db) {
  const q = {
    list: db.prepare('SELECT * FROM inbox_messages WHERE player_id = ? ORDER BY created_at DESC, rowid DESC'),
    get: db.prepare('SELECT * FROM inbox_messages WHERE id = ? AND player_id = ?'),
    has: db.prepare('SELECT 1 FROM inbox_messages WHERE player_id = ? AND template_id = ?').pluck(),
    insert: db.prepare('INSERT INTO inbox_messages (id, player_id, template_id, created_at, vars) VALUES (?, ?, ?, ?, ?)'),
    templateIds: db.prepare('SELECT template_id FROM inbox_messages WHERE player_id = ? ORDER BY created_at, rowid').pluck(),
    resolve: db.prepare('UPDATE inbox_messages SET resolved = 1, action = ? WHERE id = ? AND resolved = 0'),
    setAction: db.prepare('UPDATE inbox_messages SET action = ? WHERE id = ?'),
    resolveTemplate: db.prepare('UPDATE inbox_messages SET resolved = 1 WHERE player_id = ? AND template_id = ? AND resolved = 0'),
    count: db.prepare('SELECT COUNT(*) FROM inbox_messages WHERE player_id = ?').pluck(),
    open: db.prepare('SELECT COUNT(*) FROM inbox_messages WHERE player_id = ? AND resolved = 0').pluck(),
  };
  return {
    list: (playerId) => q.list.all(playerId),
    get: (id, playerId) => q.get.get(id, playerId) ?? null,
    has: (playerId, templateId) => !!q.has.get(playerId, templateId),
    insert: (id, playerId, templateId, createdAt, vars) => q.insert.run(id, playerId, templateId, createdAt, vars),
    /** The templates a player had, oldest first. */
    templateIds: (playerId) => q.templateIds.all(playerId),
    /** True when this call resolved it (an action counts once). */
    resolve: (id, action) => q.resolve.run(action, id).changes === 1,
    setAction: (id, action) => q.setAction.run(action, id),
    resolveTemplate: (playerId, templateId) => q.resolveTemplate.run(playerId, templateId),
    count: (playerId) => q.count.get(playerId),
    /** Unresolved messages. */
    open: (playerId) => q.open.get(playerId),
  };
}
