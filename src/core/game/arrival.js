// Free flight: arriving in the arena opens the match menu (SOLO / LAN / ONLINE); ONLINE matches and their prize.
// A part of Game (core/Game.js adds these members to its prototype).

import { CONFIG } from '../../config.js';

export const arrivalPart = {
  /**
   * Opens the match menu when your rider flies into the arena (again only after flying out), and for the LAN host
   * once more when the last one arrives.
   */
  watchArrival() {
    const p = this.ctx.player;
    if (!p || this.sim.phase !== 'roam') return;
    const inside = this.ctx.pitch.inArena(p.pos);
    const gathered = this.inLan && this.net.isHost && this.sim.gathered;
    if (inside && this.ui === 'playing' && (!this.wasInside || (gathered && !this.wasGathered))) this.showArrival();
    this.wasInside = inside;
    this.wasGathered = gathered;
  },

  showArrival() {
    this.ui = 'arrival';
    this.playerControl.interrupt();
    this.input.captureKeys = false;
    this.input.releaseAll();
    this.input.exitLock();
    this.menus.showArrival();
    this.sfx.play('whistle');
  },

  /** "Keep flying": back to the free flight. */
  keepFlying() {
    if (this.ui !== 'arrival') return;
    this.ui = 'playing';
    this.menus.hideAll();
    document.activeElement?.blur?.();
    this.input.captureKeys = true;
    this.input.requestLock();
  },

  /**
   * The start button of the menu in the arena: SOLO right away; LAN opens the room of the LAN server (the host starts
   * it there); ONLINE asks for a match and the server finds the players (or stops searching). In a LAN match the host
   * starts it once everybody is there.
   */
  startFromArrival() {
    if (this.inLan) return this.net.begin();
    const mode = this.settings.matchMode;
    if (mode === 'LAN') {
      this.quitToMenu();
      this.menus.setMode('lan');
    } else if (mode === 'ONLINE') {
      if (this.online.stores.world.get().matchmaking) this.online.leaveMatchmaking();
      else this.online.joinMatchmaking(this.matchSettings());
    } else {
      this.onlineMatch = null;
      this.beginMatch();
    }
  },

  /** MatchSettings of an ONLINE match from the choices in the arena. */
  matchSettings() {
    const s = this.settings;
    return { mode: 'ONLINE', arenaId: this.ctx.pitch.arena, pitchSize: s.pitchSize, difficulty: s.difficulty, humansPerTeam: s.humansPerTeam };
  },

  /**
   * The server found an ONLINE match. A server then runs it over the realtime connection (net/protocol.js, as a LAN
   * match); the mocks stand in by starting a local match and paying its prize afterwards.
   */
  onMatchFound({ matchId, settings }) {
    this.onlineMatch = { matchId, settings, prize: null };
    this.toasts.show({ kind: 'MATCH', title: CONFIG.ui.arrival.found });
    if (this.online.source.kind === 'mock') {
      Object.assign(this.settings, { pitchSize: settings.pitchSize, difficulty: settings.difficulty });
      this.beginMatch();
    } else if (!this.net) {
      this.connectLan();
    }
  },

  onMatchPrize({ matchId, transaction }) {
    if (this.onlineMatch?.matchId !== matchId) return;
    this.onlineMatch.prize = transaction;
    if (this.ui === 'over') this.menus.showPrize(transaction);
  },
};
