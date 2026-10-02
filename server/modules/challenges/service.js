// @ts-check
// Challenges of the open world and their leaderboards.
// RINGS: challenge:start gives a token and the server time; the attempt's proof is checked (shared/src/challengeProof.js).
// DISCOVERY: done when the WorldHost sees the player within its radius; the page reports nothing.
// LOGIC: a puzzle at a place that moves (rotation, activeHours); it is a dialogue with its NPC, the answer is checked
//   by the scenario engine; the next puzzle of content/logicPuzzles.json comes with every move.
// Rewards are taxed income through the ledger, the first time only.
import { randomBytes } from 'node:crypto';
import { checkRun } from '../../../shared/src/challengeProof.js';
import { EVENTS } from '../../../shared/src/events.js';
import { maxRoamSpeed } from '../../../src/rules/restrictions.js';
import { SERVER_CONFIG } from '../../config.js';
import { AppError } from '../../plugins/errors.js';
import { hours } from '../../lib/clock.js';
import { localize } from '../../lib/text.js';

/** @typedef {import('../../../shared/src/types.js').Challenge} Challenge */
/** @typedef {import('../../../shared/src/types.js').LeaderboardEntry} LeaderboardEntry */

const CH = SERVER_CONFIG.challenges;
const TOKEN_BYTES = 16;
const MS = 1000;

export function createChallengeService(ctx) {
  const { db, clock, content, players, outcomes, texts, bus } = ctx;
  const q = {
    state: db.prepare('SELECT * FROM challenge_state WHERE challenge_id = ?'),
    setState: db.prepare(`INSERT INTO challenge_state (challenge_id, rotation_index, scenario_id, active_until) VALUES (?, ?, ?, ?)
      ON CONFLICT(challenge_id) DO UPDATE SET rotation_index = excluded.rotation_index, scenario_id = excluded.scenario_id,
      active_until = excluded.active_until`),
    run: db.prepare('INSERT INTO challenge_runs (token, player_id, challenge_id, started_at) VALUES (?, ?, ?, ?)'),
    getRun: db.prepare('SELECT * FROM challenge_runs WHERE token = ? AND player_id = ?'),
    useRun: db.prepare('UPDATE challenge_runs SET used = 1 WHERE token = ? AND used = 0'),
    result: db.prepare('SELECT * FROM challenge_results WHERE player_id = ? AND challenge_id = ?'),
    best: db.prepare(`INSERT INTO challenge_results (player_id, challenge_id, best_time_ms, completed_at) VALUES (?, ?, ?, ?)
      ON CONFLICT(player_id, challenge_id) DO UPDATE SET best_time_ms = MIN(COALESCE(best_time_ms, excluded.best_time_ms), excluded.best_time_ms)`),
    board: db.prepare(`SELECT r.best_time_ms, p.public_nickname FROM challenge_results r JOIN players p ON p.id = r.player_id
      WHERE r.challenge_id = ? AND r.best_time_ms IS NOT NULL ORDER BY r.best_time_ms, r.completed_at LIMIT ?`),
    better: db.prepare('SELECT COUNT(*) FROM challenge_results WHERE challenge_id = ? AND best_time_ms < ?').pluck(),
  };
  const logic = content.challenges.filter((c) => c.kind === 'LOGIC');
  const puzzlesOf = (ch) => [ch.scenarioId, ...(content.logicPuzzles[ch.id] ?? [])];

  /** The current place and puzzle of a LOGIC challenge (rotated when its time is up). */
  function stateOf(ch) {
    let s = q.state.get(ch.id);
    const now = clock.now();
    if (!s || Date.parse(s.active_until) <= now) {
      const index = s ? (s.rotation_index + 1) % ch.rotation.length : 0;
      const puzzles = puzzlesOf(ch);
      const scenario = s ? puzzles[(puzzles.indexOf(s.scenario_id) + 1) % puzzles.length] : puzzles[0];
      q.setState.run(ch.id, index, scenario, clock.iso(now + hours(ch.activeHours)));
      s = q.state.get(ch.id);
    }
    return s;
  }
  const positionOf = (ch) => (ch.kind === 'LOGIC' ? ch.rotation[stateOf(ch).rotation_index] : ch.position);

  /** @returns {Challenge} */
  function view(ch, locale) {
    /** @type {Challenge} */
    const out = { id: ch.id, worldId: ch.worldId, kind: ch.kind, label: localize(ch.label, locale), position: positionOf(ch), reward: ch.reward };
    if (ch.rings) out.rings = ch.rings;
    if (ch.timeLimitSec) out.timeLimitSec = ch.timeLimitSec;
    if (ch.kind === 'LOGIC') Object.assign(out, { activeUntil: stateOf(ch).active_until, npcId: content.scenarios[ch.scenarioId].npcId });
    return out;
  }

  /** @returns {LeaderboardEntry[]} */
  const leaderboard = (id) => q.board.all(id, CH.leaderboardSize).map((r, i) => ({ rank: i + 1, nickname: r.public_nickname, timeMs: r.best_time_ms }));

  /** The first completion pays the reward (taxed) and tells the quests. */
  function firstCompletion(playerId, ch, timeMs) {
    const first = !q.result.get(playerId, ch.id);
    q.best.run(playerId, ch.id, timeMs, clock.iso());
    if (!first) return {};
    const player = players.get(playerId);
    const label = localize(ch.label, player.locale);
    const paid = ch.kind === 'LOGIC' ? null : ctx.payIncome(playerId, { gross: ch.reward, reasonCode: 'CHALLENGE_REWARD', description: ctx.describe('CHALLENGE_REWARD', player.locale, { label }) });
    bus.emit('challenge:completed', { playerId, challengeId: ch.id });
    if (!paid) return {};
    const money = { coinsDelta: paid.transaction.amount, grossAmount: paid.gross, taxAmount: paid.tax, netAmount: paid.net };
    return { transaction: paid.transaction, outcome: outcomes.lesson('challengeReward', player.locale, money, { gross: paid.gross, tax: paid.tax, net: paid.net }) };
  }

  // DISCOVERY: flying close is enough.
  bus.on('world:moved', ({ playerId, worldId, p }) => {
    for (const ch of content.challenges) {
      if (ch.kind !== 'DISCOVERY' || ch.worldId !== worldId) continue;
      if (Math.hypot(p[0] - ch.position.x, p[1] - ch.position.y, p[2] - ch.position.z) > ch.radius || q.result.get(playerId, ch.id)) continue;
      const { outcome } = db.transaction(() => firstCompletion(playerId, ch, null))();
      const { locale } = players.get(playerId);
      const n = texts.notifications.discovered;
      const body = outcome ? `${localize(ch.label, locale)} · ${outcome.explanation}` : localize(ch.label, locale);
      ctx.notify(playerId, EVENTS.NOTIFICATION, { notification: { kind: 'REWARD', title: localize(n.title, locale), body, refId: ch.id } });
    }
  });

  // LOGIC: a right answer completes the challenge (the scenario paid the reward).
  bus.on('scenario:finished', ({ playerId, scenario, outcomeKey }) => {
    for (const ch of logic) {
      if (puzzlesOf(ch).includes(scenario.id) && scenario.outcomes[outcomeKey].verdict === 'GOOD') firstCompletion(playerId, ch, null);
    }
  });

  // The NPC of a LOGIC challenge asks today's puzzle, and only at today's place (when the player is flying).
  ctx.dialogueGates.push((player, npc) => {
    const ch = npc && logic.find((c) => content.scenarios[c.scenarioId].npcId === npc.id);
    if (!ch) return null;
    const here = ctx.hub?.positionOf(player.id, ch.worldId);
    const at = positionOf(ch);
    if (here && Math.hypot(here[0] - at.x, here[2] - at.z) > CH.logicPresenceRadius) throw new AppError('CONFLICT', 'fly to the puzzle first');
    return stateOf(ch).scenario_id;
  });

  return {
    list(worldId, locale) {
      return content.challenges.filter((c) => !worldId || c.worldId === worldId).map((c) => view(c, locale));
    },

    /** challenge:start (realtime): a token for a RINGS flight, or null. */
    start(playerId, challengeId) {
      const ch = content.index.challenge.get(challengeId);
      if (ch?.kind !== 'RINGS') return null;
      const token = randomBytes(TOKEN_BYTES).toString('hex');
      const startedAt = clock.now();
      q.run.run(token, playerId, ch.id, startedAt);
      return { challengeId: ch.id, token, startedAt };
    },

    attempt(player, id, { timeMs, proof }) {
      const ch = content.index.challenge.get(id);
      if (!ch) throw new AppError('NOT_FOUND', `challenge ${id}`);
      if (ch.kind !== 'RINGS') throw new AppError('VALIDATION', 'only RINGS have attempts');
      const run = q.getRun.get(proof.token, player.id) ?? null;
      const now = clock.now();
      if (run && now - run.started_at > (ch.timeLimitSec + CH.tokenGraceSec) * MS) return { accepted: false, timeMs, leaderboard: leaderboard(id) };
      const topSpeed = maxRoamSpeed(ch.worldId, players.restrictions(players.get(player.id)));
      const problem = checkRun({ challenge: ch, run: run && { challengeId: run.challenge_id, startedAt: run.started_at, used: run.used }, timeMs, proof, now, topSpeed });
      if (problem) {
        ctx.log.info({ playerId: player.id, challengeId: id, problem }, 'challenge attempt refused');
        return { accepted: false, timeMs, leaderboard: leaderboard(id) };
      }
      const reward = db.transaction(() => {
        if (!q.useRun.run(proof.token).changes) throw new AppError('CONFLICT', 'token used');
        return firstCompletion(player.id, ch, Math.round(timeMs));
      })();
      const rank = q.better.get(id, q.result.get(player.id, id).best_time_ms) + 1;
      return { accepted: true, timeMs, rank, ...reward, leaderboard: leaderboard(id) };
    },

    leaderboard(id) {
      if (!content.index.challenge.has(id)) throw new AppError('NOT_FOUND', `challenge ${id}`);
      return leaderboard(id);
    },

    /** Cron: LOGIC challenges move on when their time is up. */
    rotate() {
      for (const ch of logic) stateOf(ch);
    },
  };
}
