// @ts-check
// An ONLINE line-up of one arena and its match (CONFIG.arenas.*.match: the teams, pitch and bots everybody plays it
// with). Joining (a role) takes a place on the team with fewer people; the first one starts a countdown
// (quick.startDelaySec), cut short once everybody is ready or every place is taken. Bots fly the free places. A
// latecomer takes over a bot of the running match, a leaver hands theirs to one. When it is done, everybody is out.
import { CONFIG } from '../../src/config.js';
import { DayClock } from '../../src/core/DayClock.js';
import { MSG, QUICK_PHASES, pickSeat, teamSlots } from '../../src/net/protocol.js';
import { arenaMatch } from '../../src/world/Pitch.js';
import { SERVER_CONFIG } from '../config.js';
import { MatchRun } from './MatchRun.js';

const Q = SERVER_CONFIG.quick;
const [IDLE, GATHERING, RUNNING] = QUICK_PHASES;
const ENDING = ['ending', 'over']; // phases of a match too late to join

export class QuickMatch {
  /** @param {string} arena */
  constructor(arena) {
    this.match = arenaMatch(arena);
    this.arena = this.match.arena;
    this.phase = IDLE;
    /** @type {Map<number, { conn: any, slot: { team: string, role: string, index: number }, ready: boolean }>} */
    this.seats = new Map();
    this.startsIn = 0;
    this.day = new DayClock(Q.daytime);
    /** @type {MatchRun | null} */
    this.run = null;
  }

  get places() {
    return this.match.teams.length * teamSlots().length;
  }

  /** Its match is over or about to be: too late to join, and a new line-up of the arena forms instead. */
  get ending() {
    return this.phase === RUNNING && ENDING.includes(this.run.host.phase);
  }

  /** Room for one more: gathering, or a running match not yet ending with a bot to take over. */
  get open() {
    return !this.ending && this.seats.size < this.places;
  }

  /** quick:join { role }: a place (again: another role while gathering); during the match, straight in. */
  join(conn, role) {
    if (!CONFIG.roles[role]) return false;
    if (conn.room !== this) conn.room?.remove(conn);
    const had = this.seats.get(conn.id);
    if (had && (this.phase === RUNNING || had.slot.role === role)) return true;
    this.seats.delete(conn.id);
    const slot = pickSeat([...this.seats.values()].map((s) => s.slot), this.match.teams, role);
    if (!slot) {
      if (had) this.seats.set(conn.id, had);
      return !!had;
    }
    const seat = { conn, slot, ready: had?.ready ?? false };
    this.seats.set(conn.id, seat);
    conn.room = this;
    if (this.phase === IDLE) {
      this.phase = GATHERING;
      this.startsIn = Q.startDelaySec;
    } else if (this.phase === RUNNING && !this.run.enter(conn, slot)) {
      this.seats.delete(conn.id);
      conn.room = null;
      return false;
    }
    this.hurry();
    this.broadcast();
    return true;
  }

  /** quick:ready { ready }. */
  ready(conn, ready) {
    const seat = this.seats.get(conn.id);
    if (!seat) return;
    seat.ready = !!ready;
    this.hurry();
    this.broadcast();
  }

  /** Everybody ready or every place taken: the countdown is cut short. */
  hurry() {
    const all = [...this.seats.values()];
    if (this.phase === GATHERING && (all.every((s) => s.ready) || all.length >= this.places)) this.startsIn = Math.min(this.startsIn, Q.readyDelaySec);
  }

  /** quick:leave, leaving the match or a closed page: out of the line-up; a rider of the running match goes to a bot. */
  remove(conn) {
    if (!this.seats.delete(conn.id)) return;
    conn.room = null;
    this.run?.release(conn);
    if (!this.seats.size) {
      this.run = null;
      this.phase = IDLE;
    }
    this.broadcast();
  }

  /** A person sent a new hello: the others see the new name. */
  profileChanged() {
    this.broadcast();
  }

  state() {
    const out = {
      t: MSG.QUICK,
      arena: this.arena,
      phase: this.phase,
      seats: [...this.seats.values()].map(({ conn, slot, ready }) => ({ id: conn.id, name: conn.profile.name, ...slot, ready })),
    };
    if (this.phase === GATHERING) out.startsIn = Math.max(0, this.startsIn);
    return out;
  }

  broadcast() {
    const state = this.state();
    for (const { conn } of this.seats.values()) conn.send({ ...state, you: conn.id });
  }

  /** The countdown ran out: the match starts for everybody in the line-up, bots fly the rest. */
  start() {
    this.run = new MatchRun(this.match, [...this.seats.values()], this.day, Q.returnAfterSec);
    this.phase = RUNNING;
    this.broadcast();
  }

  /** The clock: the countdown, the match, and everybody out once it is done. */
  tick(elapsed) {
    this.day.advance(elapsed);
    if (this.phase === GATHERING) {
      this.startsIn -= elapsed;
      if (this.startsIn <= 0) this.start();
    } else if (this.phase === RUNNING && this.run.tick(elapsed)) {
      this.run.end();
      for (const { conn } of this.seats.values()) conn.room = null;
      this.seats.clear();
      this.run = null;
      this.phase = IDLE;
    }
  }

  /** A line-up or match message of a person in it. */
  handle(conn, msg) {
    if (!this.seats.has(conn.id)) return;
    if (msg.t === MSG.QUICK_READY) this.ready(conn, msg.ready);
    else if (msg.t === MSG.QUICK_LEAVE || msg.t === MSG.LEAVE) this.remove(conn);
    else this.run?.handle(conn, msg);
  }
}

/** The ONLINE line-ups of the server: an open one of the arena asked for, or a new one. */
export class QuickMatches {
  constructor() {
    /** @type {QuickMatch[]} */
    this.list = [];
  }

  /** quick:join { arena, role }. */
  join(conn, arena, role) {
    const id = arenaMatch(arena).arena;
    if (conn.room instanceof QuickMatch && conn.room.arena === id && !conn.room.ending) return conn.room.join(conn, role);
    const here = this.list.filter((q) => q.arena === id && q.open);
    let quick = here.find((q) => q.phase === RUNNING) ?? here.find((q) => q.phase === GATHERING);
    if (!quick) this.list.push((quick = new QuickMatch(id)));
    return quick.join(conn, role);
  }

  tick(elapsed) {
    for (const q of this.list) q.tick(elapsed);
    this.list = this.list.filter((q) => q.phase !== IDLE);
  }
}
