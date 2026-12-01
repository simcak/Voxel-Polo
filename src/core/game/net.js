// The connection of the page to a SKYHOOP server (LAN, ONLINE): one websocket, open while something needs it.
// A part of Game (core/Game.js adds these members to its prototype).

import { NetClient } from '../../net/NetClient.js';
import { Realtime } from '../../net/realtime.js';
import { pickSource, wsUrl } from '../../net/source.js';

export const netPart = {
  /** A server the page can reach (it came from one, or it is a development page): the match channel to it. */
  connectNet() {
    const source = pickSource();
    if (!source.origin) return;
    const realtime = new Realtime(() => new WebSocket(wsUrl(source.origin)));
    const net = (this.net = new NetClient(realtime));
    net.onStart = (setup, you) => this.startNetMatch(setup, you);
    net.onSnapshot = (snap) => this.inNetMatch && this.mirror.applySnapshot(snap);
    net.onRoster = (riders) => this.inNetMatch && this.mirror.applyRoster(riders).forEach((r) => this.buildView(r));
    net.onEnd = () => this.inNetMatch && this.quitToMenu();
    realtime.onStatus((status) => status === 'closed' && this.inNetMatch && this.quitToMenu());
  },
};
