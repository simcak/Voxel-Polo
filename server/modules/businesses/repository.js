// @ts-check
export function createBusinessRepository(db) {
  const q = {
    insert: db.prepare(`INSERT INTO businesses (id, building_id, owner_id, idea_id, lease_ends_at, daily_fees, revenue_today, day_started_at,
      status, created_at) VALUES (?, ?, ?, NULL, ?, 0, 0, ?, 'ACTIVE', ?)`),
    get: db.prepare('SELECT * FROM businesses WHERE id = ? AND owner_id = ?'),
    mine: db.prepare("SELECT * FROM businesses WHERE owner_id = ? AND status = 'ACTIVE' ORDER BY created_at"),
    active: db.prepare("SELECT * FROM businesses WHERE status = 'ACTIVE'"),
    idea: db.prepare('UPDATE businesses SET idea_id = ?, daily_fees = ? WHERE id = ? AND idea_id IS NULL'),
    day: db.prepare('UPDATE businesses SET revenue_today = ?, day_started_at = ? WHERE id = ?'),
    end: db.prepare("UPDATE businesses SET status = 'ENDED' WHERE id = ?"),
  };
  return {
    insert: (...a) => q.insert.run(...a),
    get: (id, ownerId) => q.get.get(id, ownerId) ?? null,
    mine: (ownerId) => q.mine.all(ownerId),
    active: () => q.active.all(),
    setIdea: (id, ideaId, fees) => q.idea.run(ideaId, fees, id).changes === 1,
    day: (id, revenue, startedAt) => q.day.run(revenue, startedAt, id),
    end: (id) => q.end.run(id),
  };
}
