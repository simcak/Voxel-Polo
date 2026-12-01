// @ts-check
// A match on the server with the people in it, shared by the LAN lobby and the ONLINE line-ups: `start` to each person
// who enters (at the start, or taking over a bot later), snapshots on the clock, `roster` when people come and go,
// `end` once the match has been over for a while. The match protocol is the game's (src/net/protocol.js).
import { CONFIG } from '../../src/config.js';
import { MSG } from '../../src/net/protocol.js';
import { MatchHost } from './MatchHost.js';
import { tickMatch } from './matchLoop.js';

export class MatchRun {
  /**
   * @param {{ teams: string[], pitchSize: string, arena: string, difficulty: string }} match
   * @param {{ conn: any, slot: { team: string, role: string, index: number } }[]} people
   * @param {{ time: number }} day  the sky everybody in it sees
   * @param {number} afterSec  seconds after the end celebration before `end`
   */
  constructor(match, people, day, afterSec) {
    const humans = people.map(({ conn, slot }) => ({ ...slot, owner: conn.id, name: conn.profile.name, skinId: conn.profile.skinId }));
    this.host = new MatchHost({ ...match, humans });
    this.day = day;
    this.endAfter = CONFIG.match.endCelebration + afterSec;
    /** @type {Map<number, any>} */
    this.conns = new Map();
    for (const { conn } of people) this.admit(conn);
  }

  /** Sends `start` to a person whose rider is in the match. */
  admit(conn) {
    this.conns.set(conn.id, conn);
    conn.send({ t: MSG.START, setup: this.host.setupMessage(), you: conn.id });
  }

  /** A person takes over the bot of `slot` during the match. False when that place has no bot to take over. */
  enter(conn, slot) {
    if (!this.host.join(conn.id, conn.profile, slot)) return false;
    this.admit(conn);
    this.sendRoster();
    return true;
  }

  /** A person leaves: a bot flies on with their rider. */
  release(conn) {
    if (!this.conns.delete(conn.id)) return;
    this.host.leave(conn.id);
    this.sendRoster();
  }

  get people() {
    return this.conns.size;
  }

  /** The people's own riders (state) and their ball commands (cmd). */
  handle(conn, msg) {
    if (!this.conns.has(conn.id)) return;
    if (msg.t === MSG.STATE) this.host.applyState(conn.id, msg.r);
    else if (msg.t === MSG.CMD && typeof msg.name === 'string') this.host.command(conn.id, msg.name, msg.payload);
  }

  sendRoster() {
    const riders = this.host.roster();
    for (const conn of this.conns.values()) conn.send({ t: MSG.ROSTER, riders });
  }

  /** The clock. True once the match is done (over, celebrated and shown for a while). */
  tick(elapsed) {
    tickMatch(this.host, elapsed, [...this.conns.values()].map((conn) => ({ conn, owner: conn.id })), this.day.time);
    return this.host.overFor > this.endAfter;
  }

  /** `end` with the final numbers to everybody still in it. */
  end() {
    const stats = this.host.stats();
    for (const conn of this.conns.values()) conn.send({ t: MSG.END, stats });
    this.conns.clear();
  }
}
