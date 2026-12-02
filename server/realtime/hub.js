// @ts-check
// The realtime hub: one websocket per page at NET.path. `hello` says who flies (name, skin); the LAN lobby, the ONLINE
// line-ups and the match a page plays in get their own messages; anything unknown or too frequent is dropped, and too
// many drops close the connection.
import { WebSocketServer } from 'ws';
import { MSG, NET } from '../../src/net/protocol.js';
import { SERVER_CONFIG } from '../config.js';
import { readProfile } from '../profile.js';
import { LanRoom } from './LanRoom.js';
import { QuickMatches } from './QuickMatch.js';
import { messageLimiter } from './rateLimit.js';

const R = SERVER_CONFIG.realtime;
const OPEN = 1;
const LAN = [MSG.LAN_CLAIM, MSG.LAN_OPTIONS, MSG.LAN_START];
const ROOM = [MSG.QUICK_READY, MSG.QUICK_LEAVE, MSG.STATE, MSG.CMD, MSG.LEAVE];

/** One page on the websocket. `id` is its number in the match protocol (`you`, rider owner). */
export class Connection {
  constructor(id, ws) {
    this.id = id;
    this.ws = ws;
    this.profile = readProfile({}, id); // until its hello
    this.room = null;       // the LAN lobby or the ONLINE line-up it is in
    this.violations = [];   // times of dropped messages
  }

  send(msg) {
    if (this.ws.readyState === OPEN) this.ws.send(JSON.stringify(msg));
  }
}

/** @param {import('node:http').Server} server */
export function createHub(server) {
  const wss = new WebSocketServer({ server, path: NET.path, maxPayload: R.maxPayloadBytes });
  /** @type {Map<number, Connection>} */
  const conns = new Map();
  const lan = SERVER_CONFIG.lan.enabled ? new LanRoom() : null;
  const quick = new QuickMatches();
  const allow = messageLimiter(NET.stateRate, R);
  let nextId = 1;

  wss.on('connection', (ws) => {
    const conn = new Connection(nextId++, ws);
    conns.set(conn.id, conn);
    ws.on('message', (data) => {
      let msg;
      try {
        msg = JSON.parse(String(data));
      } catch {
        return;
      }
      if (msg && typeof msg === 'object' && typeof msg.t === 'string') dispatch(conn, msg);
    });
    ws.on('close', () => {
      conns.delete(conn.id);
      conn.room?.remove(conn);
    });
  });

  function dispatch(conn, msg) {
    if (!allow(conn, msg)) return dropped(conn);
    if (msg.t === MSG.HELLO) {
      conn.profile = readProfile(msg, conn.id);
      conn.send({ t: MSG.WELCOME, you: conn.id, name: conn.profile.name });
      conn.room?.profileChanged();
    } else if (msg.t === MSG.LAN_JOIN && lan) lan.join(conn);
    else if (msg.t === MSG.LAN_LEAVE && lan) lan.remove(conn);
    else if (LAN.includes(msg.t) && lan && conn.room === lan) lan.handle(conn, msg);
    else if (msg.t === MSG.QUICK_JOIN) quick.join(conn, msg.arena, msg.role);
    else if (ROOM.includes(msg.t)) conn.room?.handle(conn, msg);
    else dropped(conn);
  }

  /** A dropped message: too many in a short time close the connection. */
  function dropped(conn) {
    const now = Date.now();
    const window = R.violationWindowSec * 1000;
    conn.violations = conn.violations.filter((t) => now - t < window);
    conn.violations.push(now);
    if (conn.violations.length > R.maxViolations) conn.ws.close(R.closeCode);
  }

  return {
    conns,
    lan,
    quick,
    /** The clock of the lobby, the line-ups and their matches. */
    tick(elapsed) {
      lan?.tick(elapsed);
      quick.tick(elapsed);
    },
    close() {
      for (const c of conns.values()) c.ws.terminate();
      wss.close();
    },
  };
}
