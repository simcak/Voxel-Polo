// @ts-check
// The realtime hub: one websocket per page at NET.path on the same port as REST. `hello { token, locale }` signs a page
// in as a player (world, arena, notifications). Messages go by their `t`; anything unknown is dropped. The match
// protocol of the game (state, cmd) goes to the match of the arena the page plays in.
import { WebSocketServer } from 'ws';
import { NET } from '../../src/net/protocol.js';
import { SERVER_CONFIG } from '../config.js';

const R = SERVER_CONFIG.realtime;
const OPEN = 1;
const MATCH_MESSAGES = new Set(['state', 'cmd']);

/** One page on the websocket. `id` is its number in the match protocol (`you`, rider owner). */
export class Connection {
  constructor(id, ws) {
    this.id = id;
    this.ws = ws;
    this.playerId = null;   // after hello { token }
    this.match = null;      // the arena whose match this page plays in
    this.world = null;      // the WorldHost the player flies in
    this.violations = [];   // times of dropped messages
  }

  send(msg) {
    if (this.ws.readyState === OPEN) this.ws.send(JSON.stringify(msg));
  }
}

/**
 * @param {import('fastify').FastifyInstance} app
 * @param {{ handlers?: Record<string, (conn: Connection, msg: any) => void>, onClose?: (conn: Connection) => void }} [extra]
 */
export function createHub(app, extra = {}) {
  const wss = new WebSocketServer({ server: app.server, path: NET.path, maxPayload: R.maxPayloadBytes });
  /** @type {Map<number, Connection>} */
  const conns = new Map();
  let nextId = 1;
  const handlers = { ...extra.handlers };
  const closers = extra.onClose ? [extra.onClose] : [];
  const tickers = [];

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
      for (const fn of closers) fn(conn);
    });
  });

  function dispatch(conn, msg) {
    if (hub.allow && !hub.allow(conn, msg)) return dropped(conn);
    if (MATCH_MESSAGES.has(msg.t)) {
      if (conn.match) conn.match.handle(conn, msg);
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
    /** The players with a page signed in now. */
    players() {
      return new Set([...conns.values()].map((c) => c.playerId).filter(Boolean));
    },
    /** Notifications, wallet, inbox and restrictions go only to the player they belong to. */
    sendToPlayer(playerId, t, payload) {
      for (const c of hub.connectionsOf(playerId)) c.send({ t, ...payload });
    },
    tick(elapsed) {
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
  return hub;
}
