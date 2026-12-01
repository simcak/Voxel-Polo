import { MSG } from './protocol.js';

/**
 * A match the server runs, on the page's one connection (net/realtime.js): the server's `start` (the line-up and this
 * page's place in it), `snap`, `roster` and `end` come in; the own rider's state and the ball commands go out
 * (net/protocol.js). `onStart`, `onSnapshot`, `onRoster` and `onEnd` are set by the page.
 */
export class NetClient {
  constructor(channel) {
    this.channel = channel;
    this.onStart = null;
    this.onSnapshot = null;
    this.onRoster = null;
    this.onEnd = null;
    channel.onMatch((msg) => this.handle(msg));
  }

  handle(msg) {
    if (msg.t === MSG.START) this.onStart?.(msg.setup, msg.you);
    else if (msg.t === MSG.SNAP) this.onSnapshot?.(msg);
    else if (msg.t === MSG.ROSTER) this.onRoster?.(msg.riders);
    else if (msg.t === MSG.END) this.onEnd?.(msg.stats);
  }

  sendState(packed) {
    this.channel.sendRaw({ t: MSG.STATE, r: packed });
  }

  command(name, payload) {
    this.channel.sendRaw({ t: MSG.CMD, name, payload });
  }

  /** Out of the match: a bot of the server flies on with the rider. */
  leaveMatch() {
    this.channel.sendRaw({ t: MSG.LEAVE });
  }
}
