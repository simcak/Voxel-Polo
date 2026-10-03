// The arena of the city on the page: its panel and keys, signing up, practice against bots, the match of the server
// (mirrored), the result, and the way back to riding around without leaving the world (the same pitch, no reload,
// the rider on from where it was).
// A part of Game (core/Game.js adds these members to its prototype).

import { CONFIG } from '../../config.js';
import { arenaMatch } from '../../world/Pitch.js';

const AP = CONFIG.arenaPanel;
const TX = CONFIG.ui.texts;
const MS = 1000;

export const arenaPart = {
  /** Playing a match the server runs (the page mirrors it). */
  get inArenaMatch() {
    return this.playing?.kind === 'server';
  },

  /** Practising against bots in this page (no coins). */
  get inPractice() {
    return this.playing?.kind === 'practice';
  },

  /** Riding around the city, inside its arena. */
  get atArena() {
    const p = this.ctx.player;
    return !!p && !this.playing && this.sim.phase === 'roam' && this.ctx.pitch.inArena(p.pos);
  },

  /** The arena of the shared world as the server last said (null offline). */
  get arenaState() {
    return this.shared ? this.online.stores.world.get().arena : null;
  },

  /** This player's seat in the line-up, or null. */
  get arenaSeat() {
    const id = this.online.profile?.id;
    return this.arenaState?.seats.find((s) => s.playerId === id) ?? null;
  },

  /** The match channel of the server (once the source is known): its start, snapshots and end. */
  connectMatches() {
    const net = this.net;
    net.onStart = (setup, you, matchId) => this.startArenaMatch(setup, you, matchId);
    net.onSnapshot = (snap) => this.inArenaMatch && this.mirror.applySnapshot(snap);
    net.onEnd = () => this.inArenaMatch && this.backToRoam();
    this.online.realtime.onStatus((status) => status === 'closed' && this.inArenaMatch && this.backToRoam());
    this.online.stores.world.on(({ arena }) => this.onArenaState(arena));
  },

  /** A new state of the arena: the countdown restarts from it; the mocks stand in for the server's match here. */
  onArenaState(state) {
    if (state === this.lastArena) return;
    this.lastArena = state;
    // Who plays which rider of the running match: names and skins (a latecomer takes over a bot).
    if (this.inArenaMatch && state?.phase === 'RUNNING') for (const r of this.mirror.applySeats(state.seats)) this.buildView(r);
    if (state?.phase === 'GATHERING') this.arenaClock = { startsIn: state.startsIn, at: performance.now() };
    const seat = this.arenaSeat;
    if (this.online.source.kind === 'mock' && state?.phase === 'RUNNING' && seat && !this.playing && state.matchId !== this.standIn) {
      this.standIn = state.matchId; // the mocks have no referee: the page plays the match in its seat, they pay the prize
      this.startPractice(seat.role, { seat, matchId: state.matchId });
    }
  },

  /** The keys of the arena (controls.keys): roles, sign up and ready, practice, leave. True when one was used. */
  arenaKey(code, wheelOpen) {
    const K = CONFIG.controls.keys;
    if (wheelOpen || this.ui !== 'playing' || this.playing || (!this.atArena && !this.arenaSeat)) return false;
    const role = Object.keys(CONFIG.roles)[K.arenaRoles.indexOf(code)];
    if (role) this.pickArenaRole(role);
    else if (K.arenaPractice.includes(code)) this.startPractice(this.arenaRole);
    else if (K.arenaLeave.includes(code)) this.arenaLeave();
    else if (K.interact.includes(code)) this.arenaEnter();
    else return false;
    return true;
  },

  /** The role for the next match; signed up and waiting, the seat changes with it. */
  pickArenaRole(role) {
    this.arenaRole = role;
    const seat = this.arenaSeat;
    if (seat && seat.role !== role && this.arenaState.phase === 'GATHERING') this.online.arenaJoin(role);
  },

  /** Enter in the arena: sign up (during a match: take over a bot), signed up: ready or not; offline: practice. */
  arenaEnter() {
    if (!this.shared) return this.startPractice(this.arenaRole);
    const seat = this.arenaSeat;
    if (!seat) this.online.arenaJoin(this.arenaRole);
    else if (this.arenaState.phase === 'GATHERING') this.online.arenaReady(!seat.ready);
    return null;
  },

  arenaLeave() {
    if (this.arenaSeat) this.online.arenaLeave();
  },

  /**
   * A match of the arena in this page against bots: practice (no coins), or, with `matchId`, the mocks' stand-in for
   * the server's match in the player's `seat`.
   */
  startPractice(role, { seat = null, matchId = null } = {}) {
    if (this.playing || (this.arenaSeat && !matchId)) return; // signed up: the next match is the server's
    const match = arenaMatch(this.ctx.pitch.arena);
    this.useSim(this.localSim);
    this.playing = { kind: matchId ? 'standIn' : 'practice', matchId };
    const human = { team: seat?.team ?? match.teams[0], role: seat?.role ?? role, index: seat?.index ?? 0, controller: 'local', name: TX.playerName };
    this.localSim.setup({ ...match, humans: [human] });
    this.enterMatch();
  },

  /** The server started a match with this page in it (or let it take over a bot): fly our rider, mirror the rest. */
  startArenaMatch(setup, you, matchId) {
    this.playing = { kind: 'server', matchId };
    this.useSim(this.mirror);
    this.ctx.remote = true;
    this.ctx.command = (name, payload) => this.net.command(name, payload);
    this.mirror.setup(setup, you, (packed) => this.net.sendState(packed));
    this.enterMatch();
  },

  /** A match begins: the result of the last one goes, the HUD and the camera are the match's. */
  enterMatch() {
    this.arenaResult = null;
    this.sfx.unlock();
    this.enterPlay();
  },

  /** Esc → Leave the match: a bot takes over (on the server), we ride on from where our rider is. */
  leaveMatch() {
    if (!this.playing) return;
    if (this.playing.kind !== 'practice') this.online.arenaLeave();
    this.arenaResult = null;
    this.backToRoam();
    this.hud.feed(CONFIG.ui.arena.left, null);
    if (this.ui === 'paused') this.resume();
  },

  /** The match is over: its result in the panel; practice and the mocks' stand-in end here, the server says when. */
  matchOver() {
    const play = this.playing;
    const p = this.ctx.player;
    if (!play || !p) return;
    const m = this.ctx.match;
    const outcome = m.winner === null ? 'draw' : m.winner === p.team ? 'win' : 'loss';
    this.arenaResult = {
      matchId: play.matchId, outcome, score: this.ctx.pitch.teams.map((t) => m.score[t] ?? 0), stats: { ...p.stats },
      practice: play.kind === 'practice', prize: null, until: performance.now() + AP.resultSec * MS,
    };
    if (play.kind === 'standIn') this.online.dev?.reportMatch(play.matchId, { won: outcome === 'win', goals: p.stats.goals });
    if (play.kind !== 'server') this.backToRoam();
  },

  /** match:prize: the taxed prize of the match just played. */
  onMatchPrize({ matchId, transaction }) {
    if (this.arenaResult && this.arenaResult.matchId === matchId) this.arenaResult.prize = transaction;
  },

  /**
   * Back to riding around the city on the same pitch, on from where the match rider is. The menus, the mouse and the
   * camera stay as they are.
   */
  backToRoam() {
    const p = this.ctx.player;
    const at = p && { pos: p.pos.clone(), yaw: p.yaw, pitch: p.mode === 'fly' ? p.pitch : 0, vel: p.vel.clone() };
    this.playing = null;
    this.ctx.remote = false;
    this.ctx.command = this.localCommand;
    this.useSim(this.localSim);
    this.localSim.setupRoam({ arena: this.ctx.pitch.arena, at, name: TX.playerName });
    this.playerControl.reset();
  },

  /** Every frame: the panel, and leaving the arena while the line-up gathers gives the seat up. */
  updateArena() {
    const state = this.arenaState;
    const seat = this.arenaSeat;
    if (seat && state.phase === 'GATHERING' && !this.playing && this.sim.phase === 'roam' && !this.atArena) this.arenaLeave();
    if (this.arenaResult && performance.now() > this.arenaResult.until) this.arenaResult = null;
    const visible = this.ui === 'playing' && !this.playing && (this.atArena || !!seat);
    const left = this.arenaClock ? this.arenaClock.startsIn - (performance.now() - this.arenaClock.at) / MS : 0;
    this.arenaPanel.update({
      visible,
      shared: this.shared,
      title: CONFIG.arenas[this.ctx.pitch.arena]?.name ?? '',
      phase: state?.phase ?? 'IDLE',
      seats: state?.seats ?? [],
      mine: seat,
      myId: this.online.profile?.id ?? null,
      startsIn: Math.max(0, Math.ceil(left)),
      score: state?.score ?? null,
      teams: arenaMatch(this.ctx.pitch.arena).teams,
      role: this.arenaRole,
      result: this.arenaResult && { ...this.arenaResult, until: 0 },
    });
  },
};
