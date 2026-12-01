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

  /** The SOLO match of the menu's choices: { arena, teams, pitchSize, difficulty }. */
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
    this.localSim.setup({ ...match, humans: [{ team: match.teams[0], role: this.settings.role, index: 0, controller: 'local', name: TX.playerName }] });
    this.enterPlay();
  },

  /** The server started a match with this page in it (or let it take over a bot): fly our rider, mirror the rest. */
  startNetMatch(setup, you) {
    this.useSim(this.mirror);
    this.ctx.remote = true;
    this.ctx.command = (name, payload) => this.net.command(name, payload);
    this.mirror.setup(setup, you, (packed) => this.net.sendState(packed));
    this.sfx.unlock();
    this.enterPlay();
  },

  /** Out of the server's match (a bot flies on with the rider): the page plays its own simulation again. */
  leaveNetMatch() {
    if (!this.inNetMatch) return;
    this.net?.leaveMatch();
    this.ctx.remote = false;
    this.ctx.command = this.localCommand;
    this.useSim(this.localSim);
  },

  /** The match is over: the end screen; the player's rider joins the bots for the fly-around behind it. */
  finish() {
    const { ctx } = this;
    this.ui = 'over';
    this.playerControl.interrupt();
    this.input.exitLock();
    this.input.captureKeys = false;
    this.hud.hide();
    this.menus.showEnd(ctx.match, ctx.player);
    if (ctx.player && this.sim === this.localSim) ctx.player.controller = 'ai';
    ctx.player = null;
  },

  /** End screen "Play again": the same match once more. */
  playAgain() {
    this.startSolo();
  },

  /** End screen "Change team or role": the menu, on the page of the mode just played. */
  changeTeamRole() {
    this.quitToMenu();
    this.menus.setMode(this.mode);
  },
};
