// @ts-check
// The realtime hub: one websocket per page at NET.path on the same port as REST. On connect a page gets `welcome`
// (as the LAN server always did). `hello { token }` signs it in as a player (world, notifications, matchmaking);
// a LAN lobby message (`hello` without a token, `name`, `claim`, …) makes it a member of the LAN room.
// Messages go by their `t`; anything unknown is dropped. The match protocol of the game rides the same connection.
import { WebSocketServer } from 'ws';
import { NET } from '../../src/net/protocol.js';
import { SERVER_CONFIG } from '../config.js';
import { LanRoom, LAN_MESSAGES } from './rooms.js';

const R = SERVER_CONFIG.realtime;
const OPEN = 1;

/** One page on the websocket. `id` is its number in the match protocol (`you`, rider owner). */
export class Connection {
  constructor(id, ws) {
    this.id = id;
    this.ws = ws;
    this.playerId = null;   // after hello { token }
    this.lanName = null;    // the name of hello / name
    this.room = null;       // the LAN room, once a member
    this.match = null;      // an ONLINE match (matchmaking)
    this.world = null;      // the WorldHost the player flies in
    this.violations = [];   // times of dropped messages
  }

  send(msg) {
    if (this.ws.readyState === OPEN) this.ws.send(JSON.stringify(msg));
  }
}

/**
 * @param {import('fastify').FastifyInstance} app
 * @param {object} ctx  the server context (app.js)
 * @param {{ handlers?: Record<string, (conn: Connection, msg: any) => void>, onClose?: (conn: Connection) => void }} [extra]
 */
export function createHub(app, ctx, extra = {}) {
  const wss = new WebSocketServer({ server: app.server, path: NET.path, maxPayload: R.maxPayloadBytes });
  /** @type {Map<number, Connection>} */
  const conns = new Map();
  let nextId = 1;
  const room = new LanRoom({ onMatchOver: (host, owners, matchId) => ctx.onMatchOver?.(host, owners, matchId) });
  const handlers = { ...extra.handlers };
  const closers = extra.onClose ? [extra.onClose] : [];

  wss.on('connection', (ws) => {
    const conn = new Connection(nextId++, ws);
    conns.set(conn.id, conn);
    conn.send({ t: 'welcome', you: conn.id });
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
      room.remove(conn);
      for (const fn of closers) fn(conn);
    });
  });

  function dispatch(conn, msg) {
    if (hub.allow && !hub.allow(conn, msg)) return dropped(conn);
    if (msg.t === 'hello' && msg.token !== undefined) {
      handlers.hello?.(conn, msg);
      return;
    }
    if (conn.match && (msg.t === 'state' || msg.t === 'cmd' || msg.t === 'leave')) {
      conn.match.handle(conn, msg);
      return;
    }
    if (LAN_MESSAGES.has(msg.t)) {
      if (msg.t === 'hello' || msg.t === 'name') conn.lanName = msg.name ?? conn.lanName;
      if (!room.has(conn) && !conn.match) room.join(conn);
      room.handle(conn, msg);
      return;
    }
    if (msg.t === 'state' || msg.t === 'cmd') {
      room.handle(conn, msg);
      return;
    }
    const handler = handlers[msg.t];
    if (handler) handler(conn, msg);
    else dropped(conn);
  }

  /** A dropped message: too many in a short time closes the connection. */
  function dropped(conn) {
    const now = Date.now();
    const window = R.violationWindowSec * 1000;
    conn.violations = conn.violations.filter((t) => now - t < window);
    conn.violations.push(now);
    if (conn.violations.length > R.maxViolations) conn.ws.close(R.closeCode);
  }

  const hub = {
    wss,
    room,
    conns,
    /** Set by the realtime modules: rate limits per message type. */
    allow: /** @type {null | ((conn: Connection, msg: any) => boolean)} */ (null),
    on(type, handler) {
      handlers[type] = handler;
    },
    onClose(fn) {
      closers.push(fn);
    },
    /** Every connection of a player (a player may have more pages open). */
    connectionsOf(playerId) {
      return [...conns.values()].filter((c) => c.playerId === playerId);
    },
    /** Notifications, wallet, inbox and restrictions go only to the player they belong to. */
    sendToPlayer(playerId, t, payload) {
      for (const c of hub.connectionsOf(playerId)) c.send({ t, ...payload });
    },
    tick(elapsed) {
      room.tick(elapsed);
      for (const fn of tickers) fn(elapsed);
    },
    onTick(fn) {
      tickers.push(fn);
    },
    close() {
      for (const c of conns.values()) c.ws.terminate();
      wss.close();
    },
  };
  const tickers = [];
  return hub;
}
