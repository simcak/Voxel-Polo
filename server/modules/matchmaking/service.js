// @ts-check
// ONLINE matchmaking: a queue per MatchSettings (ids validated against src/config.js). When the queue has two
// teams of people, or its oldest player has waited config.matchmaking.maxWaitSec, bots fill the free places,
// a MatchHost starts and everybody gets match:found and the game's `start`. Needs an open realtime connection.
import { CONFIG } from '../../../src/config.js';
import { TEAM_IDS, matchTeams, arenaId } from '../../../src/world/Pitch.js';
import { teamSlots } from '../../../src/net/protocol.js';
import { EVENTS } from '../../../shared/src/events.js';
import { SERVER_CONFIG } from '../../config.js';
import { MatchHost } from '../../realtime/MatchHost.js';
import { AppError } from '../../plugins/errors.js';
import { newId } from '../../lib/ids.js';
import { visibleSkin } from '../../realtime/WorldHost.js';
import { OnlineMatch } from './OnlineMatch.js';
import { createPrizes } from './prizes.js';

const MM = SERVER_CONFIG.matchmaking;
const MS = 1000;
const TEAMS = 2;

/** @typedef {import('../../../shared/src/types.js').MatchSettings} MatchSettings */

export function createMatchmaking(ctx) {
  const { players, clock } = ctx;
  /** @type {Map<string, { settings: MatchSettings, entries: { playerId: string, conn: any, at: number }[] }>} */
  const queues = new Map();
  /** @type {Set<OnlineMatch>} */
  const matches = new Set();
  const payPrizes = createPrizes(ctx);
  ctx.onMatchOver = payPrizes; // LAN rooms pay the same way

  const keyOf = (s) => [s.arenaId, s.pitchSize, s.difficulty, s.humansPerTeam].join('|');
  const status = (playerId) => {
    for (const q of queues.values()) if (q.entries.some((e) => e.playerId === playerId)) return { status: 'QUEUED', queued: q.entries.length };
    return { status: 'IDLE' };
  };

  function remove(playerId) {
    for (const [key, q] of queues) {
      q.entries = q.entries.filter((e) => e.playerId !== playerId);
      if (!q.entries.length) queues.delete(key);
    }
  }

  function start(settings, entries) {
    const teams = matchTeams(TEAM_IDS[0], TEAM_IDS[1]);
    const slots = teamSlots();
    const humans = entries.map((e, i) => ({
      team: teams[i % TEAMS], ...slots[Math.floor(i / TEAMS)], name: players.get(e.playerId).public_nickname, owner: e.conn.id,
    }));
    const host = new MatchHost({ teams, pitchSize: settings.pitchSize, arena: arenaId(settings.arenaId), difficulty: settings.difficulty, humans });
    const match = new OnlineMatch({
      id: newId('match'), settings, host, conns: entries.map((e) => e.conn), onOver: payPrizes, onEnd: (m) => matches.delete(m),
    });
    matches.add(match);
    const people = entries.map((e, i) => {
      const row = players.get(e.playerId);
      return { id: row.id, nickname: row.public_nickname, skinId: visibleSkin(row, players.restrictions(row)), team: humans[i].team };
    });
    const setup = host.setupMessage();
    for (const e of entries) {
      e.conn.send({ t: EVENTS.MATCH_FOUND, matchId: match.id, settings, players: people });
      e.conn.send({ t: 'start', setup, you: e.conn.id });
    }
    return match;
  }

  return {
    matches,

    /** POST /matchmaking/join */
    join(player, settings) {
      if (settings.mode !== 'ONLINE') throw new AppError('VALIDATION', 'only ONLINE is matched (SOLO runs in the browser, LAN in a room)');
      if (!CONFIG.arenas[settings.arenaId] || !CONFIG.pitch.sizes.some((s) => s.id === settings.pitchSize) || !CONFIG.ai.levels[settings.difficulty]) {
        throw new AppError('VALIDATION', 'unknown arena, pitch size or difficulty');
      }
      const conns = ctx.hub.connectionsOf(player.id);
      const conn = conns[conns.length - 1];
      if (!conn) throw new AppError('CONFLICT', 'open the realtime connection first');
      if (conns.some((c) => c.match) || ctx.hub.room.members.get(conn.id)?.slot) throw new AppError('CONFLICT', 'already in a match');
      remove(player.id);
      const key = keyOf(settings);
      if (!queues.has(key)) queues.set(key, { settings, entries: [] });
      queues.get(key).entries.push({ playerId: player.id, conn, at: clock.now() });
      return status(player.id);
    },

    /** POST /matchmaking/leave */
    leave(player) {
      remove(player.id);
      return status(player.id);
    },

    /** Starts the matches that are due. */
    tick() {
      const now = clock.now();
      for (const [key, q] of queues) {
        q.entries = q.entries.filter((e) => e.conn.ws.readyState === e.conn.ws.OPEN && !e.conn.match);
        const full = TEAMS * q.settings.humansPerTeam;
        while (q.entries.length >= full || (q.entries.length && now - q.entries[0].at >= MM.maxWaitSec * MS)) {
          start(q.settings, q.entries.splice(0, full));
        }
        if (!q.entries.length) queues.delete(key);
      }
    },

    /** The match clock (with the LAN room's, see app.js). */
    tickMatches(elapsed) {
      for (const m of matches) m.tick(elapsed);
    },

    closed(conn) {
      if (conn.playerId && !ctx.hub.connectionsOf(conn.playerId).length) remove(conn.playerId);
      conn.match?.remove(conn);
    },
  };
}
