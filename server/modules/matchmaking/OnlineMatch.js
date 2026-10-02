// @ts-check
// An ONLINE match: a MatchHost on the server with the people matchmaking found (bots fill the free places). After
// match:found it runs over the same connection with the game's match protocol (start, snap, state, cmd, end).
import { CONFIG } from '../../../src/config.js';
import { DayClock } from '../../../src/core/DayClock.js';
import { SERVER_CONFIG } from '../../config.js';
import { tickMatch } from '../../realtime/matchLoop.js';

const RETURN_AFTER = CONFIG.match.endCelebration + SERVER_CONFIG.lan.returnToLobbySec;

export class OnlineMatch {
  /** @param {{ id: string, settings: object, host: import('../../realtime/MatchHost.js').MatchHost, conns: any[], onOver: Function, onEnd: Function }} o */
  constructor({ id, settings, host, conns, onOver, onEnd }) {
    this.id = id;
    this.settings = settings;
    this.host = host;
    this.members = new Map(conns.map((c) => [c.id, c]));
    this.day = new DayClock();
    this.onOver = onOver;
    this.onEnd = onEnd;
    this.prized = false;
    for (const c of conns) c.match = this;
  }

  /** state, cmd and leave of a player of this match. */
  handle(conn, msg) {
    if (!this.members.has(conn.id)) return;
    if (msg.t === 'state') this.host.applyState(conn.id, msg.r);
    else if (msg.t === 'cmd' && typeof msg.name === 'string') this.host.command(conn.id, msg.name, msg.payload);
    else if (msg.t === 'leave') this.remove(conn);
  }

  /** A player left (or closed the page): a bot flies on from where they were. */
  remove(conn) {
    this.host.leave(conn.id);
    this.members.delete(conn.id);
    conn.match = null;
  }

  tick(elapsed) {
    this.day.advance(elapsed);
    const recipients = [...this.members.values()].map((conn) => ({ conn, owner: conn.id }));
    tickMatch(this.host, elapsed, recipients, this.day.time);
    if (this.host.phase === 'over' && !this.prized) {
      this.prized = true;
      this.onOver(this.host, this.members, this.id);
    }
    if (this.host.overFor > RETURN_AFTER) {
      const stats = this.host.stats();
      for (const c of this.members.values()) {
        c.send({ t: 'end', stats });
        c.match = null;
      }
      this.onEnd(this);
    }
  }
}
