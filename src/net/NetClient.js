import { NET } from './protocol.js';
import { servedByServer } from './source.js';

/** True when the page was served by the SKYHOOP server (it adds a meta tag): a LAN lobby is there. */
export const lanAvailable = servedByServer;
const RETRY_MS = 2000;           // without a shared channel: wait this long before reconnecting

/**
 * The page's connection to the LAN server: lobby updates in, own rider state and ball commands out.
 * Reconnects by itself if the server restarts, until `disconnect()`. `onLobby`, `onStart`, `onSnapshot`, `onEnd` are set by the page.
 * With a `channel` (net/realtime.js) it shares the page's one realtime connection instead of opening its own.
 */
export class NetClient {
  constructor({ name, channel = null }) {
    this.name = name;
    this.channel = channel;
    this.you = null;
    this.lobby = null;
    this.status = 'connecting';   // 'connecting' | 'online' | 'offline'
    this.onLobby = null;
    this.onStart = null;
    this.onSnapshot = null;
    this.onEnd = null;
    if (channel) {
      channel.onMatch((msg) => !this.closed && this.handle(msg));
      channel.onStatus((status) => {
        if (this.closed) return;
        this.status = status === 'open' ? 'online' : status === 'closed' ? 'offline' : 'connecting';
        if (status === 'closed') {
          this.lobby = null;
          this.onLobby?.(null);
        }
      });
    }
    this.connect();
  }

  connect() {
    this.closed = false;
    if (this.channel) {
      this.channel.use('lan', { name: this.name });
      this.status = this.channel.status === 'open' ? 'online' : 'connecting';
      return;
    }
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
      if (!this.closed) setTimeout(() => !this.closed && this.ws === ws && this.connect(), RETRY_MS);
    });
  }

  /** Leaves the lobby (and any place in it) and stops reconnecting until `connect()`. */
  disconnect() {
    this.closed = true;
    if (this.channel) this.channel.release('lan');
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
    if (this.channel) this.channel.sendRaw(msg);
    else if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(msg));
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
