/**
 * The match of the arena on the page's one realtime connection (net/realtime.js): the server's `start` (the line-up
 * and this page's place in it), `snap` and `end` come in; the own rider's state and the ball commands go out
 * (net/protocol.js). `onStart`, `onSnapshot` and `onEnd` are set by the page.
 */
export class NetClient {
  constructor(channel) {
    this.channel = channel;
    this.onStart = null;
    this.onSnapshot = null;
    this.onEnd = null;
    channel.onMatch((msg) => this.handle(msg));
  }

  handle(msg) {
    if (msg.t === 'start') this.onStart?.(msg.setup, msg.you, msg.matchId);
    else if (msg.t === 'snap') this.onSnapshot?.(msg);
    else if (msg.t === 'end') this.onEnd?.(msg.stats);
  }

  sendState(packed) {
    this.channel.sendRaw({ t: 'state', r: packed });
  }

  command(name, payload) {
    this.channel.sendRaw({ t: 'cmd', name, payload });
  }

  /** Out of the match: a bot of the server flies on with the rider. */
  leaveMatch() {
    this.channel.sendRaw({ t: 'leave' });
  }
}
