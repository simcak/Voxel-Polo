// @ts-check
// Quests: the content quests with each player's status. A quest is done when its goal (content/questGoals.json)
// happens: a scenario finished (optionally with given outcomes), a challenge completed, or an event (auction:won).
import { AppError } from '../../plugins/errors.js';
import { localize } from '../../lib/text.js';

/** @typedef {import('../../../shared/src/types.js').Quest} Quest */

export function createQuestService(ctx) {
  const { db, content, clock, bus } = ctx;
  const q = {
    status: db.prepare('SELECT quest_id, status FROM quests WHERE player_id = ?'),
    set: db.prepare(`INSERT INTO quests (player_id, quest_id, status, updated_at) VALUES (?, ?, ?, ?)
      ON CONFLICT(player_id, quest_id) DO UPDATE SET status = excluded.status, updated_at = excluded.updated_at`),
  };
  const statuses = (playerId) => new Map(q.status.all(playerId).map((r) => [r.quest_id, r.status]));

  /** @returns {Quest} */
  function view(quest, status, locale) {
    /** @type {Quest} */
    const out = { id: quest.id, kind: quest.kind, title: localize(quest.title, locale), summary: localize(quest.summary, locale), status };
    for (const key of ['npcId', 'worldId', 'position']) if (quest[key] !== undefined) out[key] = quest[key];
    return out;
  }

  const done = (playerId, questId) => q.set.run(playerId, questId, 'DONE', clock.iso());
  const goals = Object.entries(content.questGoals);

  bus.on('scenario:finished', ({ playerId, scenario, outcomeKey }) => {
    for (const [id, g] of goals) if (g.scenarioId === scenario.id && (!g.outcomes || g.outcomes.includes(outcomeKey))) done(playerId, id);
  });
  bus.on('challenge:completed', ({ playerId, challengeId }) => {
    for (const [id, g] of goals) if (g.challengeId === challengeId) done(playerId, id);
  });
  bus.on('auction:won', ({ playerId }) => {
    for (const [id, g] of goals) if (g.event === 'auction:won') done(playerId, id);
  });

  return {
    list(player) {
      const own = statuses(player.id);
      return content.quests.map((quest) => view(quest, own.get(quest.id) ?? quest.status, player.locale));
    },

    accept(player, id) {
      const quest = content.index.quest.get(id);
      if (!quest) throw new AppError('NOT_FOUND', `quest ${id}`);
      const status = statuses(player.id).get(id) ?? quest.status;
      if (status === 'DONE') throw new AppError('CONFLICT', 'quest done');
      if (status === 'AVAILABLE') q.set.run(player.id, id, 'ACTIVE', clock.iso());
      return view(quest, 'ACTIVE', player.locale);
    },
  };
}
