import { CONFIG } from '../config.js';
import { EVENTS } from '../../shared/src/events.js';

// Messages of the match protocol of the game (net/protocol.js): they go to NetClient, the rest are world events.
const MATCH_MESSAGES = new Set(['welcome', 'lobby', 'start', 'snap', 'end']);
const OPEN = 1;                  // WebSocket.OPEN (the mock socket uses the same number)

/**
 * The page's one realtime connection (docs/CLAUDE.md §6.4). It opens while somebody uses it (the world after the
 * guest login, a LAN lobby, a match) and closes when nobody does. Its first message is `hello` with the token (and the
 * LAN name). World events of shared/src/events.js go to `on(EVENTS.X, fn)`, the match protocol to `onMatch(fn)`
 * (NetClient). While it is in use it reconnects after a pause that doubles (CONFIG.server.reconnect).
 */
export class Realtime {
  constructor(openSocket) {
    this.openSocket = openSocket;   // () => WebSocket-like (send, close, readyState, addEventListener)
    this.users = new Set();
    this.hello = {};
    this.status = 'closed';         // 'closed' | 'connecting' | 'open'
    this.retry = 0;
    this.ws = null;
    this.listeners = new Map();
    this.matchListeners = new Set();
    this.statusListeners = new Set();
  }

  get available() {
    return !!this.openSocket;
  }

  /** Starts using the connection for `user` ('world', 'lan'…); `hello` adds fields to the first message. */
  use(user, hello = {}) {
    if (!this.openSocket) return;
    const changed = Object.entries(hello).some(([k, v]) => this.hello[k] !== v);
    Object.assign(this.hello, hello);
    this.users.add(user);
    if (!this.ws) this.connect();
    else if (changed && this.status === 'open') this.sendRaw({ t: EVENTS.HELLO, ...this.hello });
  }

  /** `user` is done with the connection; without users it closes. */
  release(user) {
    this.users.delete(user);
    if (!this.users.size) this.close();
  }

  connect() {
    clearTimeout(this.timer);
    const ws = (this.ws = this.openSocket());
    this.setStatus('connecting');
    ws.addEventListener('open', () => {
      if (this.ws !== ws) return;
      this.retry = 0;
      this.sendRaw({ t: EVENTS.HELLO, ...this.hello }); // first, so whatever the listeners send next is signed in
      this.setStatus('open');
    });
    ws.addEventListener('message', (e) => this.ws === ws && this.receive(e.data));
    ws.addEventListener('close', () => {
      if (this.ws !== ws) return;
      this.ws = null;
      this.setStatus('closed');
      if (!this.users.size) return;
      const [first, longest] = CONFIG.server.reconnect;
      const wait = Math.min(longest, first * 2 ** this.retry++);
      this.timer = setTimeout(() => this.users.size && !this.ws && this.connect(), wait * 1000);
    });
  }

  close() {
    clearTimeout(this.timer);
    const ws = this.ws;
    this.ws = null;
    if (!ws) return;
    ws.close();
    this.setStatus('closed');
  }

  receive(data) {
    let msg;
    try {
      msg = JSON.parse(data);
    } catch {
      return;
    }
    if (!msg || typeof msg.t !== 'string') return;
    if (MATCH_MESSAGES.has(msg.t)) {
      for (const fn of this.matchListeners) fn(msg);
      return;
    }
    const { t, ...payload } = msg;
    for (const fn of this.listeners.get(t) ?? []) fn(payload);
  }

  /** A client event of the contract (EVENTS.*). Nothing is sent while the connection is down. */
  send(type, payload = {}) {
    this.sendRaw({ t: type, ...payload });
  }

  sendRaw(msg) {
    if (this.ws?.readyState === OPEN) this.ws.send(JSON.stringify(msg));
  }

  /** Listens to a server event (EVENTS.*); returns the unsubscribe function. */
  on(type, fn) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type).add(fn);
    return () => this.listeners.get(type).delete(fn);
  }

  onMatch(fn) {
    this.matchListeners.add(fn);
    return () => this.matchListeners.delete(fn);
  }

  onStatus(fn) {
    this.statusListeners.add(fn);
    return () => this.statusListeners.delete(fn);
  }

  setStatus(status) {
    this.status = status;
    for (const fn of this.statusListeners) fn(status);
  }
}
