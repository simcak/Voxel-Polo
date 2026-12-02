// @ts-check
// The LAN lobby, one per server. Whoever joins first is the host (when the host leaves, the next member is). Members
// claim places by team (a free place is a bot's); the host sets the match (teams, pitch, arena, bots, time of day) and
// starts it for everybody with a place. During a match a free place can still be claimed: that person takes over its
// bot. After the match everybody is back in the lobby, in the same places.
import { CONFIG } from '../../src/config.js';
import { DayClock } from '../../src/core/DayClock.js';
import { MSG, teamSlots } from '../../src/net/protocol.js';
import { TEAM_IDS, arenaId, matchTeams } from '../../src/world/Pitch.js';
import { SERVER_CONFIG } from '../config.js';
import { MatchRun } from './MatchRun.js';

/** @typedef {{ team: string, role: string, index: number }} Slot */

export class LanRoom {
  constructor() {
    this.hostId = null;
    this.options = {
      teams: matchTeams(TEAM_IDS[0], TEAM_IDS[1]),
      pitchSize: CONFIG.pitch.defaultSize,
      arena: CONFIG.world.defaultArena,
      difficulty: CONFIG.ai.difficulty,
      daytime: CONFIG.daylight.default,
    };
    /** @type {Map<number, { conn: any, slot: Slot | null }>} */
    this.members = new Map();
    this.day = new DayClock(this.options.daytime); // the sky everybody in the lobby's match sees
    /** @type {MatchRun | null} */
    this.run = null;
  }

  /** lan:join: into the lobby (out of an ONLINE line-up first). */
  join(conn) {
    if (conn.room !== this) conn.room?.remove(conn);
    if (!this.members.has(conn.id)) this.members.set(conn.id, { conn, slot: null });
    conn.room = this;
    this.hostId ??= conn.id;
    this.broadcast();
  }

  /** lan:leave or a closed page: out of the lobby; a rider in the match goes to a bot. */
  remove(conn) {
    if (!this.members.has(conn.id)) return;
    this.run?.release(conn);
    this.members.delete(conn.id);
    conn.room = null;
    if (this.hostId === conn.id) this.hostId = this.members.keys().next().value ?? null;
    if (this.run && !this.run.people) this.run = null; // nobody left to play for
    this.broadcast();
  }

  /** A member sent a new hello (name, skin): the others see the new name. */
  profileChanged() {
    this.broadcast();
  }

  state() {
    return {
      t: MSG.LOBBY,
      hostId: this.hostId,
      options: this.options,
      running: !!this.run,
      players: [...this.members.values()].map(({ conn, slot }) => ({ id: conn.id, name: conn.profile.name, slot })),
    };
  }

  broadcast() {
    const state = this.state();
    for (const { conn } of this.members.values()) conn.send({ ...state, you: conn.id });
  }

  /** @returns {Slot | null} */
  validSlot(s) {
    const slot = { team: s?.team, role: s?.role, index: Number(s?.index) };
    return this.options.teams.includes(slot.team) && teamSlots().some((t) => t.role === slot.role && t.index === slot.index) ? slot : null;
  }

  taken(s, exceptId) {
    return [...this.members.values()].some(({ conn, slot }) => conn.id !== exceptId && slot && slot.team === s.team && slot.role === s.role && slot.index === s.index);
  }

  /** A lobby or match message of a member. */
  handle(conn, msg) {
    const member = this.members.get(conn.id);
    if (!member) return;
    const isHost = conn.id === this.hostId;
    switch (msg.t) {
      case MSG.LAN_CLAIM: {
        // Take a free place (a bot's) or give yours up (slot null). During a match this joins it.
        const slot = msg.slot === null ? null : this.validSlot(msg.slot);
        if ((msg.slot !== null && !slot) || (slot && this.taken(slot, conn.id))) break;
        this.run?.release(conn);
        member.slot = slot;
        if (this.run && slot && !this.run.enter(conn, slot)) member.slot = null;
        this.broadcast();
        break;
      }
      case MSG.LAN_OPTIONS:
        if (!isHost || this.run) break;
        this.applyOptions(msg.options ?? {});
        this.broadcast();
        break;
      case MSG.LAN_START:
        if (isHost) this.start();
        break;
      case MSG.LEAVE:
        // Out of the match (a bot flies on), back in the lobby without a place.
        this.run?.release(conn);
        member.slot = null;
        this.broadcast();
        break;
      default:
        this.run?.handle(conn, msg);
    }
  }

  applyOptions(o) {
    if (Array.isArray(o.teams)) {
      const teams = matchTeams(o.teams[0], o.teams[1]);
      if (teams.join() !== this.options.teams.join()) {
        this.options.teams = teams;
        for (const m of this.members.values()) if (m.slot && !teams.includes(m.slot.team)) m.slot = null;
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

  /** The host starts a match for everybody with a place; bots fly the free ones. */
  start() {
    const people = [...this.members.values()].filter((m) => m.slot);
    if (this.run || !people.length) return;
    const { daytime, ...match } = this.options;
    this.run = new MatchRun(match, people, this.day, SERVER_CONFIG.lan.returnToLobbySec);
    this.broadcast();
  }

  /** The clock: the sky, the match, and back to the lobby once it is done. */
  tick(elapsed) {
    this.day.advance(elapsed);
    if (!this.run?.tick(elapsed)) return;
    this.run.end();
    this.run = null;
    this.broadcast();
  }
}
