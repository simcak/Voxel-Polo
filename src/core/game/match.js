// The match flow of the page: a SOLO match against bots in this page, a match the server runs (LAN, ONLINE) mirrored
// here, the end screen and what comes after it.
// A part of Game (core/Game.js adds these members to its prototype).

import { CONFIG } from '../../config.js';
import { saveSettings } from '../settings.js';
import { matchTeams } from '../../world/Pitch.js';

const TX = CONFIG.ui.texts;

export const matchPart = {
  /** Playing a match the server runs (the page mirrors it). */
  get inNetMatch() {
    return this.sim === this.mirror;
  },

  /** The SOLO match of the menu's choices (the LAN host's too): { arena, teams, pitchSize, difficulty }. */
  soloMatch() {
    const s = this.settings;
    return { arena: s.arena, teams: matchTeams(s.team, s.rival), pitchSize: s.pitchSize, difficulty: s.difficulty };
  },

  /** SOLO: a match in this page, the player in the role picked, bots everywhere else. */
  startSolo() {
    const match = this.soloMatch();
    this.mode = 'solo';
    this.sfx.unlock();
    saveSettings(this.settings);
    this.useSim(this.localSim);
    const { role, skinId, gear } = this.settings;
    this.localSim.setup({ ...match, humans: [{ team: match.teams[0], role, index: 0, controller: 'local', name: TX.playerName, skinId, gear }] });
    this.enterPlay();
  },

  /** The server started a match with this page in it (or let it take over a bot): fly our rider, mirror the rest. */
  startNetMatch(setup, you) {
    this.mode = this.wantQuick ? 'online' : 'lan';
    this.useSim(this.mirror);
    this.ctx.remote = true;
    this.ctx.command = (name, payload) => this.net.command(name, payload);
    this.mirror.setup(setup, you, (packed) => this.net.sendState(packed));
    this.sfx.unlock();
    this.enterPlay();
  },

  /** The page plays its own simulation again; the server is not told (the match ended, or a LAN place is kept). */
  detachNet() {
    if (!this.inNetMatch) return;
    this.ctx.remote = false;
    this.ctx.command = this.localCommand;
    this.useSim(this.localSim);
  },

  /** Out of the server's match: a bot flies on with the rider (ONLINE: out of the line-up as well). */
  leaveNetMatch() {
    if (!this.inNetMatch) return;
    this.net.leaveMatch();
    if (this.mode === 'online') this.wantQuick = this.quick = null;
    this.detachNet();
  },

  /** The match is over: the end screen; the player's rider joins the bots for the fly-around behind it. */
  finish() {
    const { ctx } = this;
    this.ui = 'over';
    this.playerControl.interrupt();
    this.input.exitLock();
    this.input.captureKeys = false;
    this.hud.hide();
    this.menus.showEnd(ctx.match, ctx.player, this.mode);
    if (ctx.player && this.sim === this.localSim) ctx.player.controller = 'ai';
    ctx.player = null;
  },

  /** The menu on the page of the mode just played (the LAN lobby, the ONLINE line-up, the SOLO choices). */
  backToPage() {
    this.detachNet();
    this.showMenu();
    this.menus.setMode(this.mode);
  },

  /** End screen "Play again": SOLO the same match, LAN back to the lobby, ONLINE the next line-up of the arena. */
  playAgain() {
    if (this.mode === 'solo') return this.startSolo();
    this.backToPage();
    if (this.mode === 'online') this.quickJoin();
    return null;
  },

  /** End screen "Change team or role": the page of the mode, nothing joined yet. */
  changeTeamRole() {
    this.backToPage();
  },

  /**
   * End screen "Fly around the city" (an arena with a city): just flying, alone in this page, from over its main square.
   * A LAN place is kept (the host's next match takes you back in); the menu is in the pause.
   */
  flyAround() {
    const s = this.settings;
    this.detachNet();
    this.useSim(this.localSim);
    this.localSim.setupRoam({ arena: this.ctx.pitch.arena, name: TX.playerName, skinId: s.skinId, gear: s.gear });
    this.sfx.unlock();
    this.enterPlay();
  },
};
