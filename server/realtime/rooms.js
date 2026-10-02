// @ts-check
// A LAN room: the lobby of the LAN server as it always was (host, slots, options, `start`, the free flight,
// `begin`, the match, `end`), now one room among the other things on the connection. Whoever chooses LAN first is
// the host; when the host leaves, the next member is. The match protocol (start, snap, state, cmd, end) is the
// game's (src/net/protocol.js).
import { CONFIG } from '../../src/config.js';
import { arenaId, matchTeams, TEAM_IDS } from '../../src/world/Pitch.js';
import { teamSlots } from '../../src/net/protocol.js';
import { DayClock } from '../../src/core/DayClock.js';
import { MatchHost } from '../MatchHost.js';
import { SERVER_CONFIG } from '../config.js';
import { lanName } from '../modules/player/names.js';
import { newId } from '../lib/ids.js';
import { tickMatch } from './matchLoop.js';

const RETURN_TO_LOBBY = CONFIG.match.endCelebration + SERVER_CONFIG.lan.returnToLobbySec;

/** Messages of the LAN lobby (the game's NetClient). Any of them makes a connection a member of the room. */
export const LAN_MESSAGES = new Set(['hello', 'name', 'claim', 'options', 'start', 'begin', 'leave']);

export class LanRoom {
  /** @param {{ onMatchOver?: (host: MatchHost, owners: Map<number, any>, matchId: string) => void }} hooks */
  constructor({ onMatchOver } = {}) {
    this.hostId = null;
    this.options = {
      teams: matchTeams(TEAM_IDS[0], TEAM_IDS[1]),
      pitchSize: CONFIG.pitch.defaultSize,
      arena: CONFIG.world.defaultArena,
      difficulty: CONFIG.ai.difficulty,
      daytime: CONFIG.daylight.default,
    };
    /** @type {Map<number, { id: number, name: string, conn: any, slot: { team: string, role: string, index: number } | null }>} */
    this.members = new Map();
    this.match = null;
    this.day = new DayClock();  // the time of day everybody in the room sees
    this.onMatchOver = onMatchOver;
    this.prized = false;
  }

  has(conn) {
    return this.members.has(conn.id);
  }

  join(conn) {
    if (this.has(conn)) return;
    this.members.set(conn.id, { id: conn.id, name: lanName(conn.lanName), conn, slot: null });
    conn.room = this;
    this.hostId ??= conn.id;
  }

  /** The connection closed (or left LAN for good). */
  remove(conn) {
    if (!this.has(conn)) return;
    this.match?.leave(conn.id);
    this.members.delete(conn.id);
    conn.room = null;
    if (this.hostId === conn.id) this.hostId = this.members.keys().next().value ?? null;
    if (this.match && !this.humans().length) this.match = null; // nobody left to play for
    this.broadcast();
  }

  state() {
    return {
      t: 'lobby',
      hostId: this.hostId,
      options: this.options,
      running: !!this.match,
      players: [...this.members.values()].map((p) => ({ id: p.id, name: p.name, slot: p.slot })),
    };
  }

  broadcast() {
    const state = this.state();
    for (const p of this.members.values()) p.conn.send({ ...state, you: p.id });
  }

  humans() {
    return [...this.members.values()].filter((p) => p.slot).map((p) => ({ ...p.slot, name: p.name, owner: p.id }));
  }

  validSlot(s) {
    return !!s && this.options.teams.includes(s.team) && teamSlots().some((t) => t.role === s.role && t.index === s.index);
  }

  taken(s, exceptId) {
    return [...this.members.values()].some(
      (p) => p.id !== exceptId && p.slot && p.slot.team === s.team && p.slot.role === s.role && p.slot.index === s.index,
    );
  }

  /** Starts a match (in an arena with free flight: the flight there first, `roam`) for everybody with a place. */
  startMatch(roam = !!CONFIG.arenas[this.options.arena]?.roam) {
    if (this.match || !this.humans().length) return;
    this.match = new MatchHost({ ...this.options, humans: this.humans(), roam });
    this.matchId = newId('lan');
    this.prized = false;
    const setup = this.match.setupMessage();
    for (const p of this.members.values()) if (p.slot) p.conn.send({ t: 'start', setup, you: p.id });
    this.broadcast();
  }

  endMatch() {
    const stats = this.match.stats();
    for (const p of this.members.values()) p.conn.send({ t: 'end', stats });
    this.match = null;
    this.broadcast();
  }

  /** A lobby or match message of a member. */
  handle(conn, msg) {
    const player = this.members.get(conn.id);
    if (!player) return;
    const isHost = player.id === this.hostId;
    const match = this.match;
    switch (msg.t) {
      case 'hello':
      case 'name':
        player.name = lanName(msg.name);
        this.broadcast();
        break;
      case 'claim': {
        // Take a free slot (a bot's place) or give yours up (slot null). During a match this joins it.
        const slot = msg.slot === null ? null : { team: msg.slot?.team, role: msg.slot?.role, index: Number(msg.slot?.index) };
        if (slot && (!this.validSlot(slot) || this.taken(slot, player.id))) break;
        if (match && player.slot) match.leave(player.id);
        player.slot = slot;
        if (match && slot && match.join(player.id, player.name, slot.team, slot.role, slot.index)) {
          conn.send({ t: 'start', setup: match.setupMessage(), you: player.id });
        }
        this.broadcast();
        break;
      }
      case 'options':
        if (!isHost || match) break;
        this.applyOptions(msg.options ?? {});
        this.broadcast();
        break;
      case 'start':
        if (isHost) this.startMatch();
        break;
      case 'begin':
        // Everybody has flown into the arena: the match itself.
        if (isHost && match?.gathered) {
          this.match = null;
          this.startMatch(false);
        }
        break;
      case 'leave':
        if (match && player.slot) match.leave(player.id);
        player.slot = null;
        this.broadcast();
        break;
      case 'state':
        match?.applyState(player.id, msg.r);
        break;
      case 'cmd':
        if (typeof msg.name === 'string') match?.command(player.id, msg.name, msg.payload);
        break;
      default:
        break;
    }
  }

  applyOptions(o) {
    if (o.teams) {
      const teams = matchTeams(o.teams[0], o.teams[1]);
      if (teams.join() !== this.options.teams.join()) {
        this.options.teams = teams;
        for (const p of this.members.values()) if (p.slot && !teams.includes(p.slot.team)) p.slot = null;
      }
    }
    if (CONFIG.pitch.sizes.some((s) => s.id === o.pitchSize)) this.options.pitchSize = o.pitchSize;
    if (CONFIG.arenas[o.arena]) this.options.arena = arenaId(o.arena);
    if (CONFIG.ai.levels[o.difficulty]) this.options.difficulty = o.difficulty;
    if (CONFIG.daylight.modes[o.daytime]) {
      this.options.daytime = o.daytime;
      this.day.set(o.daytime);
    }
  }

  /** The match clock (see app.js). */
  tick(elapsed) {
    this.day.advance(elapsed);
    const match = this.match;
    if (!match) return;
    const recipients = [...this.members.values()].filter((p) => p.slot).map((p) => ({ conn: p.conn, owner: p.id }));
    tickMatch(match, elapsed, recipients, this.day.time);
    if (match.phase === 'over' && !this.prized) {
      this.prized = true;
      this.onMatchOver?.(match, new Map([...this.members.values()].map((p) => [p.id, p.conn])), this.matchId);
    }
    if (match.overFor > RETURN_TO_LOBBY) this.endMatch();
  }
}
