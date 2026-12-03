// The connection of the page to a Voxel Polo server (LAN, ONLINE): one websocket, open while the LAN or ONLINE page or a
// match of the server needs it. Being in the LAN lobby or an ONLINE line-up is a wish the page keeps, so it is sent
// again whenever the connection opens (after a reconnect too).
// A part of Game (core/Game.js adds these members to its prototype).

import { CONFIG } from '../../config.js';
import { saveSettings } from '../settings.js';
import { NetClient } from '../../net/NetClient.js';
import { MSG } from '../../net/protocol.js';
import { Realtime } from '../../net/realtime.js';
import { pickSource, wsUrl } from '../../net/source.js';
import { matchTeams } from '../../world/Pitch.js';

export const netPart = {
  /** A server the page can reach (it came from one, or it is a development page): the connection and its messages. */
  connectNet() {
    this.lobby = null;            // the LAN lobby as the server last said (null outside it)
    this.quick = null;            // the ONLINE line-up as the server last said (null outside one)
    this.netName = null;          // the nickname the server shows others (it may refuse ours)
    this.wantLan = false;
    this.wantQuick = null;        // { arena, role } of the line-up asked for
    const source = (this.netSource = pickSource()); // the menu tells a web page from the file on the disk
    if (!source.origin) return;
    const realtime = (this.realtime = new Realtime(() => new WebSocket(wsUrl(source.origin))));
    const net = (this.net = new NetClient(realtime));
    net.onStart = (setup, you) => this.startNetMatch(setup, you);
    net.onSnapshot = (snap) => this.inNetMatch && this.mirror.applySnapshot(snap);
    net.onRoster = (riders) => this.inNetMatch && this.mirror.applyRoster(riders).forEach((r) => this.buildView(r));
    net.onEnd = () => this.matchEnded();
    realtime.on(MSG.WELCOME, ({ name }) => {
      this.netName = name;
      this.menus.renderNet();
    });
    realtime.on(MSG.LOBBY, (lobby) => this.onLobby(lobby));
    realtime.on(MSG.QUICK, (quick) => {
      this.quick = quick;
      this.menus.renderNet();
    });
    realtime.onStatus((status) => {
      if (status === 'open') this.sendWishes();
      if (status === 'closed') {
        this.lobby = this.quick = null;
        if (this.inNetMatch && this.ui !== 'over') this.backToPage();
      }
      this.menus.renderNet();
    });
  },

  get netStatus() {
    return this.realtime?.status ?? 'offline';
  },

  /** Who flies, for the server's hello: the nickname, the skin and the parts of this browser. */
  helloPayload() {
    const s = this.settings;
    return { name: s.name, skinId: s.skinId, gear: s.gear, locale: s.locale };
  },

  /** The nickname changed on the LAN or ONLINE page: the server hears it at once. */
  rename(name) {
    this.settings.name = name.trim().slice(0, CONFIG.names.maxLength) || CONFIG.ui.defaultName;
    this.profileChanged();
  },

  /** The nickname, the skin or the parts changed: saved, and the server hears it (it counts from the next match). */
  profileChanged() {
    saveSettings(this.settings);
    this.realtime?.updateHello(this.helloPayload());
  },

  /** Sends what the page wants to be in (after the connection opened). */
  sendWishes() {
    if (this.wantLan) this.realtime.send(MSG.LAN_JOIN);
    if (this.wantQuick) this.realtime.send(MSG.QUICK_JOIN, this.wantQuick);
  },

  // ── LAN ──────────────────────────────────────────────────────────────────

  get isHost() {
    return !!this.lobby && this.lobby.hostId === this.lobby.you;
  },

  /** The LAN page opened: into the lobby. */
  joinLobby() {
    if (!this.net) return;
    this.wantLan = true;
    this.sentOptions = false;
    this.realtime.use('lan', this.helloPayload());
    this.sendWishes();
  },

  /** The LAN page closed: out of the lobby and any place in it. */
  leaveLobby() {
    if (!this.wantLan) return;
    this.wantLan = false;
    this.lobby = null;
    this.realtime.send(MSG.LAN_LEAVE);
    this.realtime.release('lan');
  },

  onLobby(lobby) {
    this.lobby = this.wantLan ? lobby : null;
    if (this.isHost && !this.sentOptions) {
      this.sentOptions = true;
      this.lanOptionsChanged(); // the host's menu choices become the lobby's
    }
    this.menus.renderNet();
  },

  /** The host's team, bot, arena, pitch and time-of-day choices are the lobby's options. */
  lanOptionsChanged() {
    if (!this.isHost || this.lobby.running) return;
    const { teams, pitchSize, arena, difficulty } = this.soloMatch();
    this.realtime.send(MSG.LAN_OPTIONS, { options: { teams: matchTeams(teams[0], teams[1]), pitchSize, arena, difficulty, daytime: this.settings.daytime } });
  },

  /** Takes a free place of the lobby (a bot's), or gives up your own (null). */
  claimPlace(slot) {
    this.realtime.send(MSG.LAN_CLAIM, { slot });
  },

  startLan() {
    this.sfx.unlock();
    this.realtime.send(MSG.LAN_START);
  },

  // ── ONLINE ───────────────────────────────────────────────────────────────

  /** The ONLINE page opened: the connection, so the page knows the server is there and the nickname it gets. */
  openOnline() {
    this.realtime?.use('online', this.helloPayload());
  },

  /** Find a match: into the line-up of the arena and the role picked. */
  quickJoin() {
    if (!this.net) return;
    this.sfx.unlock();
    this.wantQuick = { arena: this.settings.arena, role: this.settings.role };
    this.realtime.use('online', this.helloPayload());
    this.sendWishes();
  },

  quickReady(ready) {
    this.realtime.send(MSG.QUICK_READY, { ready });
  },

  /** Out of the line-up (or the ONLINE page closed). */
  quickLeave() {
    if (this.wantQuick) this.realtime.send(MSG.QUICK_LEAVE);
    this.wantQuick = null;
    this.quick = null;
    this.menus.renderNet();
  },

  closeOnline() {
    this.quickLeave();
    this.realtime?.release('online');
  },

  /** The server's `end`: the match is done, the line-up of an ONLINE match is gone. */
  matchEnded() {
    if (this.mode === 'online') this.wantQuick = null;
    if (!this.inNetMatch) return;
    if (this.ui !== 'over') return this.backToPage();
    this.detachNet(); // the end screen stays, the demo flies behind it
    this.startDemo();
    return null;
  },
};
