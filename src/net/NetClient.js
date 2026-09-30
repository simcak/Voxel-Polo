import { NET } from './protocol.js';

/** True when the page was served by the SKYHOOP LAN server (it adds this meta tag). */
export const lanAvailable = () => typeof document !== 'undefined' && !!document.querySelector('meta[name="skyhoop-lan"]');

/**
 * The page's connection to the LAN server: lobby updates in, own rider state and ball commands out.
 * Reconnects by itself if the server restarts, until `disconnect()`. `onLobby`, `onStart`, `onSnapshot`, `onEnd` are set by the page.
 */
export class NetClient {
  constructor({ name }) {
    this.name = name;
    this.you = null;
    this.lobby = null;
    this.status = 'connecting';   // 'connecting' | 'online' | 'offline'
    this.onLobby = null;
    this.onStart = null;
    this.onSnapshot = null;
    this.onEnd = null;
    this.connect();
  }

  connect() {
    this.closed = false;
    const scheme = location.protocol === 'https:' ? 'wss' : 'ws';
    const ws = new WebSocket(`${scheme}://${location.host}${NET.path}`);
    this.ws = ws;
    ws.addEventListener('open', () => {
      this.status = 'online';
      this.send({ t: 'hello', name: this.name });
    });
    ws.addEventListener('message', (e) => {
      if (this.ws !== ws) return;
      let msg;
      try {
        msg = JSON.parse(e.data);
      } catch {
        return;
      }
      this.handle(msg);
    });
    ws.addEventListener('close', () => {
      if (this.ws !== ws) return;
      this.status = 'offline';
      this.lobby = null;
      this.onLobby?.(null);
      if (!this.closed) setTimeout(() => !this.closed && this.ws === ws && this.connect(), 2000);
    });
  }

  /** Leaves the lobby (and any place in it) and stops reconnecting until `connect()`. */
  disconnect() {
    this.closed = true;
    this.ws?.close();
    this.ws = null;
    this.status = 'offline';
    this.lobby = null;
    this.onLobby?.(null);
  }

  handle(msg) {
    if (msg.t === 'welcome') this.you = msg.you;
    else if (msg.t === 'lobby') {
      this.lobby = msg;
      this.onLobby?.(msg);
    } else if (msg.t === 'start') this.onStart?.(msg.setup, msg.you);
    else if (msg.t === 'snap') this.onSnapshot?.(msg);
    else if (msg.t === 'end') this.onEnd?.(msg.stats);
  }

  send(msg) {
    if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(msg));
  }

  get isHost() {
    return !!this.lobby && this.lobby.hostId === this.you;
  }

  /** The slot this page's player has claimed, or null. */
  get mySlot() {
    return this.lobby?.players.find((p) => p.id === this.you)?.slot ?? null;
  }

  setName(name) {
    this.name = name;
    this.send({ t: 'name', name });
  }

  claim(slot) {
    this.send({ t: 'claim', slot });
  }

  setOptions(options) {
    this.send({ t: 'options', options });
  }

  start() {
    this.send({ t: 'start' });
  }

  leave() {
    this.send({ t: 'leave' });
  }

  /** The host starts the match once everybody has flown into the arena (free flight). */
  begin() {
    this.send({ t: 'begin' });
  }

  sendState(packed) {
    this.send({ t: 'state', r: packed });
  }

  command(name, payload) {
    this.send({ t: 'cmd', name, payload });
  }
}
