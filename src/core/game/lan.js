// LAN on the page: the lobby of the server, its host's options, a match mirrored from the server.
// A part of Game (core/Game.js adds these members to its prototype).

import { NetClient, lanAvailable } from '../../net/NetClient.js';

export const lanPart = {
  get inLan() {
    return this.sim === this.mirror;
  },

  /** The menu's LAN page opened: join the lobby (only when the page came from the LAN server). */
  joinLobby() {
    if (!lanAvailable()) return;
    if (this.net) this.net.connect();
    else this.connectLan();
  },

  /** The menu's LAN page closed: leave the lobby and any place in it. */
  leaveLobby() {
    this.net?.disconnect();
  },

  connectLan() {
    const channel = this.online.realtime.available ? this.online.realtime : null; // one connection for the world and the lobby
    const net = (this.net = new NetClient({ name: this.settings.name, channel }));
    this.menus.buildLan(net);
    net.onLobby = (lobby) => {
      if (!lobby) {
        this.sentOptions = false;                  // lost the server: send the choices again after reconnecting
        if (this.inLan) this.quitToMenu(true);
      }
      this.menus.renderLan(lobby);
      if (lobby && net.isHost && !this.sentOptions) {
        this.sentOptions = true;
        this.menuOptionsChanged(); // the host's menu choices become the lobby's
      }
    };
    net.onStart = (setup, you) => this.startLanMatch(setup, you);
    net.onSnapshot = (snap) => this.inLan && this.mirror.applySnapshot(snap);
    net.onEnd = () => {
      // Normally the end screen is already up; if the final snapshots were missed, go back to the lobby.
      if (this.inLan && (this.ui === 'playing' || this.ui === 'paused')) this.quitToMenu(true);
      this.menus.renderLan(net.lobby);
    };
  },

  /** The host's team, bot, arena and pitch choices are the LAN lobby's options. */
  menuOptionsChanged() {
    const net = this.net;
    if (!net?.isHost || net.lobby?.running) return;
    const s = this.settings;
    net.setOptions({ teams: this.teams, pitchSize: s.pitchSize, arena: s.arena, difficulty: s.difficulty, daytime: s.daytime });
  },

  /** The server started a match (or let this player join one): fly our rider, mirror the rest. */
  startLanMatch(setup, you) {
    if (this.mode !== 'online') this.mode = 'lan';
    this.sfx.unlock();
    this.useSim(this.mirror);
    this.ctx.remote = true;
    this.ctx.command = (name, payload) => this.net.command(name, payload);
    this.mirror.setup(setup, you, (packed) => this.net.sendState(packed));
    this.enterPlay();
  },

  /** Leaving a LAN match: a bot takes over our rider on the server. */
  leaveLan(keepSlot = false) {
    if (!this.inLan) return;
    if (!keepSlot) this.net.leave();
    this.ctx.remote = false;
    this.ctx.command = this.localCommand;
  },
};
