// @ts-check
// The arena of a city: one line-up and one match at a time, for everybody flying in that world. Signing up (a role)
// takes a seat on the team with fewer people; the first seat starts a countdown (config.arena.startDelaySec), cut
// short once everybody is ready. At the start only those still inside the arena play; bots fill the free places.
// A latecomer takes over a bot of the running match, a leaver hands theirs to one. The players stay in their world
// meanwhile (busy: out of its snapshots) and are put back where their rider is when they leave or the match ends.
// The match runs over the connection with the game's protocol (start, snap, state, cmd, end).
import { ARENA_PHASES } from '../../shared/src/constants.js';
import { EVENTS } from '../../shared/src/events.js';
import { CONFIG } from '../../src/config.js';
import { teamSlots } from '../../src/net/protocol.js';
import { arenaMatch } from '../../src/world/Pitch.js';
import { SERVER_CONFIG } from '../config.js';
import { newId } from '../lib/ids.js';
import { MatchHost } from './MatchHost.js';
import { tickMatch } from './matchLoop.js';

/** @typedef {import('../../shared/src/types.js').ArenaSeat} ArenaSeat */
/** @typedef {import('../../shared/src/types.js').ArenaState} ArenaState */
/** @typedef {ArenaSeat & { conn: any }} Seat */

const A = SERVER_CONFIG.arena;
const [IDLE, GATHERING, RUNNING] = ARENA_PHASES;

/**
 * Where a player who wants `role` sits: on the team with fewer people (the first one on a tie), in that role when a
 * place of it is free there, else in the first free place of that team; null when every place is taken.
 * @param {{ team: string, role: string, index: number }[]} seats @param {string[]} teams @param {string} role
 */
export function pickSeat(seats, teams, role) {
  const people = (team) => seats.filter((s) => s.team === team).length;
  for (const team of [...teams].sort((a, b) => people(a) - people(b))) {
    const free = teamSlots().filter((slot) => !seats.some((s) => s.team === team && s.role === slot.role && s.index === slot.index));
    if (free.length) return { team, ...(free.find((slot) => slot.role === role) ?? free[0]) };
  }
  return null;
}

export class ArenaHost {
  /**
   * @param {import('./WorldHost.js').WorldHost} world
   * @param {{ payPrizes?: (host: MatchHost, owners: Map<number, any>, matchId: string) => void }} hooks
   */
  constructor(world, { payPrizes } = {}) {
    this.world = world;
    this.config = arenaMatch(world.worldId);
    this.payPrizes = payPrizes;
    this.phase = IDLE;
    /** @type {Map<string, Seat>} */
    this.seats = new Map();
    this.startsIn = 0;
    /** @type {MatchHost | null} */
    this.match = null;
    this.matchId = null;
    this.prized = false;
    this.score = '';
  }

  /** @returns {ArenaState} */
  state() {
    /** @type {ArenaState} */
    const out = {
      worldId: this.world.worldId,
      phase: /** @type {ArenaState['phase']} */ (this.phase),
      seats: [...this.seats.values()].map(({ conn, ...seat }) => seat),
    };
    if (this.phase === GATHERING) out.startsIn = Math.max(0, this.startsIn);
    if (this.phase === RUNNING && this.match) {
      out.matchId = this.matchId;
      out.score = this.scoreNow();
    }
    return out;
  }

  /** Points per team of the running match, in the order of the arena's teams. */
  scoreNow() {
    const m = this.match.ctx.match;
    return this.match.ctx.pitch.teams.map((t) => m.score[t]);
  }

  broadcast() {
    this.world.broadcast(EVENTS.ARENA_STATE, this.state());
  }

  /** arena:join { role }: a seat (again: another role while the line-up gathers); during a match, straight in. */
  join(conn, role) {
    if (!CONFIG.roles[role] || !this.world.has(conn)) return;
    const had = this.seats.get(conn.playerId);
    if (had && (this.phase === RUNNING || had.role === role)) return;
    if (this.phase === RUNNING && !this.world.inArena(conn.playerId)) return; // in the arena to take over a bot
    this.seats.delete(conn.playerId);
    const at = pickSeat([...this.seats.values()], this.config.teams, role);
    if (!at) {
      if (had) this.seats.set(conn.playerId, had);
      return;
    }
    const m = this.world.members.get(conn.playerId);
    /** @type {Seat} */
    const seat = { playerId: conn.playerId, nickname: m.nickname, skinId: m.skinId, ...at, ready: had?.ready ?? false, conn };
    this.seats.set(conn.playerId, seat);
    if (this.phase === IDLE) {
      this.phase = GATHERING;
      this.startsIn = A.startDelaySec;
    } else if (this.phase === RUNNING) {
      this.enter(seat);
    }
    this.broadcast();
  }

  /** arena:ready { ready }: once every seat is ready the countdown is cut short. */
  ready(conn, ready) {
    const seat = this.seats.get(conn.playerId);
    if (!seat || seat.conn !== conn) return;
    seat.ready = !!ready;
    if (this.phase === GATHERING && [...this.seats.values()].every((s) => s.ready)) this.startsIn = Math.min(this.startsIn, A.readyDelaySec);
    this.broadcast();
  }

  /** arena:leave, a closed page or leaving the world: out of the line-up; a rider of the running match goes to a bot. */
  leave(conn) {
    const seat = this.seats.get(conn.playerId);
    if (!seat || seat.conn !== conn) return;
    this.seats.delete(conn.playerId);
    if (this.phase === RUNNING) this.release(seat);
    if (!this.seats.size) {
      if (this.phase === RUNNING) this.finish();
      else this.phase = IDLE;
    }
    this.broadcast();
  }

  /** The countdown ran out: those still in the arena play, bots fill the rest. */
  start() {
    for (const seat of [...this.seats.values()]) if (!this.world.inArena(seat.playerId)) this.seats.delete(seat.playerId);
    if (!this.seats.size) {
      this.phase = IDLE;
      this.broadcast();
      return;
    }
    const seats = [...this.seats.values()];
    const humans = seats.map((s) => ({ team: s.team, role: s.role, index: s.index, name: s.nickname, owner: s.conn.id, skinId: s.skinId }));
    this.match = new MatchHost({ ...this.config, humans });
    this.matchId = newId('match');
    this.prized = false;
    this.score = '';
    this.phase = RUNNING;
    for (const seat of seats) this.enter(seat);
    this.broadcast();
  }

  /** A seat goes into the running match (at the start, or a latecomer taking over a bot). */
  enter(seat) {
    const rider = this.match.join(seat.conn.id, seat.nickname, seat.team, seat.role, seat.index, seat.skinId);
    if (!rider) {
      this.seats.delete(seat.playerId);
      return;
    }
    seat.riderId = rider.id;
    seat.conn.match = this;
    this.world.setBusy(seat.playerId, true);
    seat.conn.send({ t: 'start', setup: this.match.setupMessage(), you: seat.conn.id, matchId: this.matchId });
  }

  /** A seat leaves the running match: a bot flies on, the player is back in the world where the rider was. */
  release(seat) {
    const rider = this.match.riderOf(seat.conn.id);
    if (rider) this.world.place(seat.playerId, rider.pos, rider.yaw, rider.pitch);
    this.match.leave(seat.conn.id);
    this.world.setBusy(seat.playerId, false);
    seat.conn.match = null;
  }

  /** The match is done: `end` to everybody in it, all back in the world where their riders are, the arena idle. */
  finish() {
    const stats = this.match.stats();
    for (const seat of this.seats.values()) {
      seat.conn.send({ t: 'end', stats });
      this.release(seat);
    }
    this.seats.clear();
    this.match = null;
    this.matchId = null;
    this.phase = IDLE;
    this.broadcast();
  }

  /** The clock of the world: the countdown, the match, its prizes once, and the way back. */
  tick(elapsed, dayTime) {
    if (this.phase === GATHERING) {
      this.startsIn -= elapsed;
      if (this.startsIn <= 0) this.start();
      return;
    }
    if (this.phase !== RUNNING) return;
    const match = this.match;
    const recipients = [...this.seats.values()].map((s) => ({ conn: s.conn, owner: s.conn.id }));
    tickMatch(match, elapsed, recipients, dayTime);
    const score = this.scoreNow().join();
    if (score !== this.score) {
      this.score = score;
      this.broadcast();
    }
    if (match.phase === 'over' && !this.prized) {
      this.prized = true;
      this.payPrizes?.(match, new Map([...this.seats.values()].map((s) => [s.conn.id, s.conn])), this.matchId);
    }
    if (match.overFor > A.returnAfterSec) this.finish();
  }

  /** The match protocol of a seated page: its own rider (state) and ball commands (cmd). */
  handle(conn, msg) {
    if (!this.match || this.seats.get(conn.playerId)?.conn !== conn) return;
    if (msg.t === 'state') this.match.applyState(conn.id, msg.r);
    else if (msg.t === 'cmd' && typeof msg.name === 'string') this.match.command(conn.id, msg.name, msg.payload);
  }
}
