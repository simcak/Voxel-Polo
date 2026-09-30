import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { createEvents } from './events.js';
import { Input } from './Input.js';
import { loadSettings, saveSettings } from './settings.js';
import { clamp, smoothstep } from './math.js';
import { Simulation } from './Simulation.js';
import { Renderer } from '../render/Renderer.js';
import { CameraRig } from '../render/CameraRig.js';
import { Effects } from '../render/Effects.js';
import { RiderView } from '../render/RiderView.js';
import { CometView, GlintView, StingerView } from '../render/BallViews.js';
import { World } from '../world/World.js';
import { matchTeams } from '../world/Pitch.js';
import { TypingChallenge } from '../control/TypingChallenge.js';
import { PlayerController } from '../control/PlayerController.js';
import { runCommand } from '../control/commands.js';
import { Hud } from '../ui/Hud.js';
import { Menus } from '../ui/Menus.js';
import { Sfx } from '../audio/Sfx.js';
import { Mirror } from '../net/Mirror.js';
import { NetClient, lanAvailable } from '../net/NetClient.js';

const M = CONFIG.match;
const F = CONFIG.flight;
const G = CONFIG.graphics;
const P = CONFIG.palette;
const CAM = CONFIG.camera;
const TX = CONFIG.ui.texts;
const ACTIVE = ['roam', 'countdown', 'play', 'goal', 'foul', 'penalty', 'ending']; // sim phases while a match (or the free flight before it) is on
const STEERING = ['roam', 'play', 'goal', 'foul', 'penalty'];                       // …and while the player steers
const BLOCKED_TINT = 0.85;                                  // how red the rival targets get when you cannot score
const trailPos = new THREE.Vector3();
const benchPos = new THREE.Vector3();

/**
 * The page: renderer, scenery, views, input, camera, HUD, menus and sound around a Simulation.
 * UI states: 'menu' (bots play behind the menu) · 'playing' · 'paused' · 'arrival' (flown into the arena during the
 * free flight: the match menu) · 'over' (end screen).
 * The Simulation (local play) or a LAN mirror (see net/) owns the game state in `ctx`.
 */
export class Game {
  constructor(root) {
    this.root = root;
    this.settings = loadSettings();
    this.events = createEvents();
    this.renderer = new Renderer(root.querySelector('#stage'), G.pixelSize);
    this.input = new Input(this.renderer.canvas);
    this.effects = new Effects(this.renderer.scene, this.renderer.camera);
    this.cameraRig = new CameraRig(this.renderer.camera);
    this.sfx = new Sfx(this.settings.volume);
    this.views = new Map();
    this.world = null;

    // Shared state: the Simulation fills the game part, the page adds its own tools.
    const ctx = (this.ctx = { events: this.events, settings: this.settings, input: this.input, camera: this.renderer.camera });
    this.localSim = new Simulation(ctx);
    this.sim = this.localSim;
    this.ballViews = {
      comet: new CometView(),
      stingers: ctx.stingers.map(() => new StingerView()),
      glint: new GlintView(),
    };
    for (const v of [this.ballViews.comet, ...this.ballViews.stingers, this.ballViews.glint]) this.renderer.scene.add(...v.objects);
    ctx.typing = new TypingChallenge(this.input, this.events);
    // Ball commands of the player: run here in single-player (a LAN client sends them to the server instead).
    ctx.command = (name, payload) => runCommand(ctx, ctx.player, name, payload);
    this.localCommand = ctx.command;
    this.mirror = new Mirror(ctx);        // a LAN match, when this page came from the LAN server
    this.playerControl = new PlayerController(ctx, this.cameraRig);
    this.hud = new Hud(root, ctx, this.playerControl);
    this.menus = new Menus(root, this);
    this.ui = 'menu';
    this.lastCount = null;

    this.events.on('sim:setup', () => this.onSetup());
    this.events.on('phase', ({ phase }) => this.onPhase(phase));
    this.events.on('demo:restart', () => this.ui === 'menu' && this.startDemo());
    this.bindPlayerEvents();
    this.bindFeedback();
    this.bindInput();
    this.startDemo();
    this.menus.show('menu');
    this.last = performance.now();
    requestAnimationFrame((t) => this.frame(t));
  }

  /** The two teams picked in the menu. */
  get teams() {
    return matchTeams(this.settings.team, this.settings.rival);
  }

  // ── Match lifecycle ──────────────────────────────────────────────────────

  /** Bots only, behind the menu. */
  startDemo() {
    this.useSim(this.localSim);
    this.localSim.setup({ teams: this.teams, pitchSize: this.settings.pitchSize, arena: this.settings.arena, demo: true });
  }

  /** The menu's Play: the match, or in an arena with free flight first the flight there from the city. */
  startMatch() {
    if (this.roams) this.startRoam('city');
    else this.beginMatch();
  }

  /** A local match in the arena, right away. */
  beginMatch() {
    this.setupLocal(false);
  }

  /** Free flight over the land around the arena: from the city, or from the arena after a match. */
  startRoam(from) {
    this.setupLocal(from);
  }

  setupLocal(roam) {
    this.sfx.unlock();
    saveSettings(this.settings);
    this.useSim(this.localSim);
    const [team] = this.teams;
    this.localSim.setup({
      teams: this.teams,
      pitchSize: this.settings.pitchSize,
      arena: this.settings.arena,
      humans: [{ team, role: this.settings.role, index: 0, controller: 'local', name: TX.playerName }],
      roam,
    });
    this.enterPlay();
  }

  /** The arena picked in the menu has land around it to fly over before the match. */
  get roams() {
    return !!CONFIG.arenas[this.settings.arena]?.roam;
  }

  /** End screen "Play again": a new local match, or back to the lobby after a LAN match. */
  playAgain() {
    if (this.inLan) this.quitToMenu(true); // keep your place for the next LAN match
    else this.beginMatch();
  }

  // ── Free flight: arriving in the arena ───────────────────────────────────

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
  }

  showArrival() {
    this.ui = 'arrival';
    this.playerControl.interrupt();
    this.input.captureKeys = false;
    this.input.releaseAll();
    this.input.exitLock();
    this.menus.showArrival();
    this.sfx.play('whistle');
  }

  /** "Keep flying": back to the free flight. */
  keepFlying() {
    if (this.ui !== 'arrival') return;
    this.ui = 'playing';
    this.menus.hideAll();
    document.activeElement?.blur?.();
    this.input.captureKeys = true;
    this.input.requestLock();
  }

  /** "Start match" in the arena: alone right away; on the LAN the host starts it once everybody is there. */
  startFromArrival() {
    if (this.inLan) this.net.begin();
    else this.beginMatch();
  }

  // ── LAN ──────────────────────────────────────────────────────────────────

  get inLan() {
    return this.sim === this.mirror;
  }

  /** The menu's LAN page opened: join the lobby (only when the page came from the LAN server). */
  joinLobby() {
    if (!lanAvailable()) return;
    if (this.net) this.net.connect();
    else this.connectLan();
  }

  /** The menu's LAN page closed: leave the lobby and any place in it. */
  leaveLobby() {
    this.net?.disconnect();
  }

  connectLan() {
    const net = (this.net = new NetClient({ name: this.settings.name }));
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
  }

  /** The host's team, bot, arena and pitch choices are the LAN lobby's options. */
  menuOptionsChanged() {
    const net = this.net;
    if (!net?.isHost || net.lobby?.running) return;
    const s = this.settings;
    net.setOptions({ teams: this.teams, pitchSize: s.pitchSize, arena: s.arena, difficulty: s.difficulty });
  }

  /** The server started a match (or let this player join one): fly our rider, mirror the rest. */
  startLanMatch(setup, you) {
    this.sfx.unlock();
    this.useSim(this.mirror);
    this.ctx.remote = true;
    this.ctx.command = (name, payload) => this.net.command(name, payload);
    this.mirror.setup(setup, you, (packed) => this.net.sendState(packed));
    this.enterPlay();
  }

  /** Leaving a LAN match: a bot takes over our rider on the server. */
  leaveLan(keepSlot = false) {
    if (!this.inLan) return;
    if (!keepSlot) this.net.leave();
    this.ctx.remote = false;
    this.ctx.command = this.localCommand;
  }

  /** Switches between the local simulation and a LAN mirror. */
  useSim(sim) {
    if (this.sim !== sim) this.sim.active = false;
    this.sim = sim;
    sim.activate();
  }

  /** Common part of starting a local or LAN match: HUD on, menus off, mouse captured. */
  enterPlay() {
    this.playerControl.reset();
    this.menus.hideAll();
    document.activeElement?.blur?.(); // Space must boost, not press the focused menu button again
    this.ui = 'playing';
    this.hud.setup();
    this.hud.show();
    if (this.sim.phase !== 'roam') this.hud.kickoff();
    this.input.captureKeys = true;
    this.input.requestLock();
    this.lastCount = null;
    const p = this.ctx.player;
    this.wasInside = !!p && this.ctx.pitch.inArena(p.pos);
    if (p) this.cameraRig.snapTo(p);
  }

  /** A new line-up was built: rebuild the scenery for a new pitch or arena, and the rider views. */
  onSetup() {
    const { ctx } = this;
    const scene = this.renderer.scene;
    this.playerControl.interrupt();
    if (!this.world || this.world.pitch !== ctx.pitch) {
      this.world?.dispose();
      this.world = new World(scene, ctx.pitch);
      this.cameraRig.setOrbit(this.world.arena.orbit, ctx.pitch.scale);
      this.renderer.camera.far = this.world.arena.view?.far ?? G.far;
      this.renderer.camera.updateProjectionMatrix();
    }
    for (const view of this.views.values()) scene.remove(...view.objects);
    this.views.clear();
    for (const r of ctx.riders) this.buildView(r);
    this.syncVisuals(0);
    this.hud.setup();
    if (ctx.player) this.cameraRig.snapTo(ctx.player);
  }

  /** The view of one rider (again when a tracker plays on in another role and changes kit). */
  buildView(rider) {
    const scene = this.renderer.scene;
    const old = this.views.get(rider);
    if (old) scene.remove(...old.objects);
    const view = new RiderView(rider);
    this.views.set(rider, view);
    scene.add(...view.objects);
  }

  onPhase(phase) {
    if (this.ui !== 'playing' && this.ui !== 'paused') return;
    if (phase === 'play' && this.lastCount !== 'go') {
      this.lastCount = 'go';
      this.hud.banner(TX.go, 'go');
      this.sfx.play('whistle');
    }
    if (phase === 'over') this.finish();
  }

  pause() {
    if (this.ui !== 'playing') return;
    this.ui = 'paused';
    this.pausedAt = performance.now();
    this.playerControl.interrupt();
    this.input.captureKeys = false;
    this.input.releaseAll();
    this.input.exitLock();
    this.menus.showPause();
  }

  resume() {
    if (this.ui !== 'paused') return;
    this.ui = 'playing';
    this.menus.hideAll();
    document.activeElement?.blur?.();
    this.input.captureKeys = true;
    this.input.requestLock();
    const p = this.ctx.player;
    if (p && this.ctx.glint.heldBy === p) this.playerControl.startCode(); // a fresh line after a pause
  }

  /** Back to the menu. From a LAN match this gives your place to a bot unless `keepSlot`. */
  quitToMenu(keepSlot = false) {
    this.input.exitLock();
    this.input.captureKeys = false;
    this.hud.hide();
    this.ui = 'menu';
    this.leaveLan(keepSlot);
    this.startDemo();
    this.menus.show('menu');
  }

  /** End screen; the player's rider joins the bots for the fly-around behind it. */
  finish() {
    const { ctx } = this;
    this.ui = 'over';
    this.input.exitLock();
    this.input.captureKeys = false;
    this.hud.hide();
    this.menus.showEnd(ctx.match, ctx.player);
    if (ctx.player && this.sim === this.localSim) ctx.player.controller = 'ai';
    ctx.player = null;
  }

  // ── Event wiring ─────────────────────────────────────────────────────────

  /** Whatever happens to the player's rider stops a typed action in progress. */
  bindPlayerEvents() {
    const { ctx, events } = this;
    const interrupt = (rider) => rider && rider === ctx.player && this.playerControl.interrupt();
    events.on('goal', () => this.playerControl.interrupt());
    events.on('match:over', () => this.playerControl.interrupt());
    for (const type of ['stung', 'knockdown', 'rider:fell']) events.on(type, ({ rider }) => interrupt(rider));
    events.on('knock', ({ victim }) => interrupt(victim));
    events.on('foul', ({ fouler }) => interrupt(fouler));
    events.on('rider:role', ({ rider }) => this.views.has(rider) && this.buildView(rider));
    events.on('goal:denied', ({ team, hoop }) => this.world?.hoops.flash(team, hoop.index));
    // A penalty shot stops whatever you were typing (unless you are sealing the Glint).
    events.on('penalty:start', () => ctx.glint.heldBy !== ctx.player && this.playerControl.interrupt());
  }

  /** Sound, particles and camera shake. Purely cosmetic reactions to game events. */
  bindFeedback() {
    const { ctx, events, sfx, effects } = this;
    const live = () => this.ui !== 'menu';
    const near = (pos, rider) => live() && (rider === ctx.player || pos.distanceTo(ctx.camera.position) < 55);
    const shake = (rider, amount) => rider === ctx.player && this.cameraRig.addShake(amount);
    const mine = (rider) => !!rider && rider === ctx.player;

    events.on('catch', ({ rider, kind }) => {
      effects.burst(ctx.comet.pos, [P.comet, P.cometSeam], { count: 10, speed: 4, life: 0.4, gravity: 0 });
      if (near(rider.pos, rider)) sfx.play(kind === 'pass' ? 'pass' : 'catch');
    });
    events.on('throw', ({ rider }) => near(rider.pos, rider) && sfx.play('throw'));
    events.on('catch:start', ({ rider }) => mine(rider) && sfx.play('swing'));
    events.on('catch:miss', ({ rider }) => mine(rider) && sfx.play('grabMiss'));
    events.on('stinger:catch', ({ rider, stinger }) => {
      effects.burst(stinger.pos, [P.paper, P.stingerGlow, P.accent], { count: 16, speed: 8, life: 0.5, gravity: 0 });
      if (near(stinger.pos, rider)) sfx.play('catch');
      shake(rider, 0.4);
    });
    events.on('stinger:throw', ({ rider, stinger }) => {
      effects.burst(stinger.pos, [P.paper, P.stingerGlow], { count: 12, speed: 7, life: 0.4, gravity: 0 });
      if (near(stinger.pos, rider)) sfx.play('hurl');
      shake(rider, 0.3);
    });
    events.on('stung', ({ rider }) => {
      effects.burst(rider.pos, [P.stinger, P.paper, P.inkSoft], { count: 20, speed: 8, life: 0.6, gravity: -3 });
      if (near(rider.pos, rider)) sfx.play('stung');
      shake(rider, 1);
    });
    events.on('bump', ({ a, b, strength, pos }) => {
      effects.burst(pos, [P.paper, P.paperShade], { count: Math.min(24, 4 + strength * 1.2), speed: 3 + strength * 0.4, life: 0.4, gravity: 0 });
      if (near(pos, mine(a) ? a : b)) sfx.play(strength >= CONFIG.physics.knockDv ? 'crash' : 'bump');
      shake(a, strength / 12);
      shake(b, strength / 12);
    });
    events.on('knock', ({ rider, victim }) => (near(victim.pos, victim) || mine(rider)) && sfx.play('steal'));
    events.on('shove', ({ rider }) => mine(rider) && sfx.play('swing'));
    events.on('reach', ({ rider }) => mine(rider) && sfx.play('reach'));
    events.on('reach:miss', ({ rider }) => mine(rider) && sfx.play('grabMiss'));
    events.on('rider:fell', ({ rider }) => {
      const wet = ctx.pitch.inWater(rider.pos);
      effects.burst(rider.pos, wet ? [P.shallows, P.shallowsLight, P.paper] : [P.grassDark, P.pitch, P.paper], { count: 26, speed: 6, life: 0.7, gravity: -8 });
      if (near(rider.pos, rider)) sfx.play(wet ? 'splash' : 'crash');
      shake(rider, 1.2);
    });
    events.on('solid:bump', ({ rider, strength, pos }) => {
      effects.burst(pos, [P.hoop, P.paper], { count: Math.min(24, 4 + strength), speed: 3 + strength * 0.3, life: 0.4, gravity: 0 });
      if (near(pos, rider)) sfx.play(strength >= CONFIG.physics.knockDv ? 'crash' : 'bump');
      shake(rider, strength / 12);
    });
    events.on('rider:mounted', ({ rider }) => mine(rider) && sfx.play('go'));
    events.on('foul', ({ fouler, victim }) => {
      if (live()) sfx.play('whistle');
      effects.burst(victim.pos, [P.danger, P.paper], { count: 16, speed: 5, life: 0.6, gravity: 0 });
      effects.burst(fouler.pos, [P.paper, P.paperShade], { count: 14, speed: 4, life: 0.5, gravity: 0 }); // arrives on the bench
    });
    events.on('rider:unbenched', ({ rider }) => {
      effects.burst(rider.pos, [CONFIG.teams[rider.team].light, P.paper], { count: 12, speed: 4, life: 0.5, gravity: 0 });
      if (mine(rider)) sfx.play('go');
    });
    events.on('notice', () => sfx.play('notice'));
    events.on('goal:denied', ({ hoop }) => {
      effects.burst(hoop.pos, [P.hoopBlocked, P.paper], { count: 20, speed: 6, life: 0.5, gravity: 0 });
      if (near(hoop.pos, null)) sfx.play('denied');
    });
    events.on('kickoff', ({ rider, kind }) => {
      if (!mine(rider)) return;
      sfx.play(kind === 'stall' ? 'grabMiss' : 'turbo');
      if (kind === 'stall') effects.burst(rider.pos, [P.inkSoft, P.paperShade], { count: 18, speed: 3, life: 0.8, gravity: 1 });
    });
    events.on('warden:autopass', ({ rider }) => mine(rider) && sfx.play('pass'));
    events.on('penalty:start', ({ team }) => {
      if (live()) sfx.play('whistle');
      this.world?.penalty(team);
    });
    events.on('penalty:go', () => live() && sfx.play('countdown'));
    events.on('penalty:end', ({ result }) => live() && result === 'saved' && sfx.play('denied'));
    events.on('drift:start', ({ rider }) => mine(rider) && sfx.play('skid'));
    events.on('drift:stage', ({ rider }) => mine(rider) && sfx.play('spark'));
    events.on('drift:turbo', ({ rider }) => mine(rider) && sfx.play('turbo'));
    events.on('shield:block', ({ rider }) => near(rider.pos, rider) && sfx.play('bubble'));
    events.on('shield:pop', ({ rider }) => near(rider.pos, rider) && sfx.play('pop'));
    events.on('trick:start', ({ rider }) => effects.burst(rider.pos, P.paper, { count: 6, speed: 3, life: 0.4, gravity: 0 }));
    events.on('trick', ({ rider, combo }) => mine(rider) && sfx.play(combo > 1 ? 'combo' : 'trick'));
    events.on('typing:start', () => sfx.play('aim'));
    events.on('typing:key', ({ correct }) => sfx.play(correct ? 'key' : 'keyError'));
    events.on('typing:end', ({ quality, reason }) => sfx.play(reason === 'done' && quality >= 0.7 ? 'typeGood' : 'typeBad'));
    events.on('aim:open', () => sfx.play('aim'));
    events.on('goal', ({ team, hoop }) => {
      const T = CONFIG.teams[team];
      effects.burst(hoop.pos, [T.color, T.light, P.paper, P.accent], { count: 120, speed: 16, life: 1.8, gravity: -7 });
      this.world?.celebrate(team, M.goalCelebration + 1);
      if (live()) sfx.play('goal');
    });
    events.on('glint:spawn', () => live() && sfx.play('glint'));
    const puff = ({ pos }) => effects.burst(pos, [P.glint, P.paper], { count: 24, speed: 6, life: 0.7, gravity: 0 });
    events.on('glint:vanish', puff);
    events.on('glint:appear', (e) => {
      puff(e);
      if (live() && ctx.player?.role === 'tracker') sfx.play('glint');
    });
    events.on('glint:grab', ({ rider }) => {
      puff({ pos: ctx.glint.pos });
      if (near(rider.pos, rider)) sfx.play('glint');
    });
    events.on('glint:escaped', ({ rider }) => {
      puff({ pos: ctx.glint.pos });
      if (near(rider.pos, rider)) sfx.play('codeFail');
    });
    events.on('glint:caught', ({ rider }) => {
      effects.burst(rider.pos, [P.glint, P.paper, P.highlight], { count: 90, speed: 12, life: 1.6, gravity: -4 });
      this.world?.celebrate(rider.team, M.goalCelebration + 1);
      if (live()) sfx.play('glint');
    });
    events.on('match:over', ({ winner }) => {
      if (winner) this.world?.celebrate(winner, 6);
      if (live()) sfx.play('victory');
    });
  }

  bindInput() {
    const { input } = this;
    input.onLockChange = (locked) => {
      if (!locked && this.ui === 'playing') this.pause();
    };
    input.onKey = (code) => {
      if (!CONFIG.controls.keys.pause.includes(code)) return;
      if (this.ui === 'playing') this.pause();
      else if (this.ui === 'arrival') this.keepFlying();
      else if (this.ui === 'paused' && performance.now() - this.pausedAt > 400) this.resume(); // the Esc that unlocked the mouse must not resume
    };
    // Any click during a match (re)locks the mouse; the HUD never blocks it.
    window.addEventListener('mousedown', () => {
      if (this.ui === 'playing' && !input.locked) input.requestLock();
    });
    window.addEventListener('blur', () => this.pause());
    document.addEventListener('visibilitychange', () => document.hidden && this.pause());
  }

  // ── Loop ─────────────────────────────────────────────────────────────────

  frame(now) {
    requestAnimationFrame((t) => this.frame(t));
    const realDt = Math.min(0.05, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    this.tick(realDt);
    this.input.endFrame();
  }

  /** Single-player only: optional slow motion while typing (a LAN match never slows down for one player). */
  typingScale() {
    return this.ctx.typing.active && CONFIG.typing.slowMo < 1 && this.sim === this.localSim ? CONFIG.typing.slowMo : 1;
  }

  tick(realDt) {
    const { ctx, sim } = this;
    const p = ctx.player;
    // A LAN match goes on while you look at the pause menu (or the match menu in the arena); a local one waits.
    const running = (this.ui !== 'paused' && this.ui !== 'arrival') || sim !== this.localSim;
    const steering = this.ui === 'playing' && !!p;
    if (running) {
      ctx.typing.update(realDt);
      if (steering && sim.phase === 'countdown') this.playerControl.updateCountdown(realDt);
      else if (steering && STEERING.includes(sim.phase)) this.playerControl.update(realDt);
      else if (p && this.ui === 'arrival') this.playerControl.hover();
      else if (p) this.playerControl.idle();
      else this.input.takeMouseDelta();
      sim.step(realDt, this.typingScale());
    }
    if (steering && sim.phase === 'countdown') this.countdownBanner(sim.countdownLeft);
    this.watchArrival();
    if (this.ui === 'arrival') this.menus.updateArrival();

    const speed = p ? p.vel.length() : 0;
    const speed01 = clamp((speed - F.cruiseSpeed) / (F.boostSpeed - F.cruiseSpeed), 0, 1);
    if (running) {
      const pen = sim.penalty;
      if (['playing', 'paused', 'arrival'].includes(this.ui) && p && ACTIVE.includes(sim.phase)) {
        if (pen && p.frozen) this.cameraRig.watch(pen.shooter, ctx.pitch.attackedGoal(pen.team), realDt);
        else this.cameraRig.follow(p, realDt, speed01, this.wardenView(p), ctx.pitch);
      } else {
        this.cameraRig.orbit(realDt);
      }
      this.syncVisuals(realDt);
    }

    const flying = this.ui === 'playing' && !!p;
    ctx.danger = flying ? this.stingerDanger(p) : 0;
    this.sfx.ambience(flying ? speed / F.boostSpeed : 0, ctx.danger);
    if (running && this.world) {
      this.updateHoopTints();
      const own = this.ui === 'playing' || this.ui === 'paused' ? p : null;
      this.world.update(realDt, ctx.camera, own?.hasComet ? p.team : null, own?.pos ?? null);
      this.effects.update(realDt * sim.timeScale(), flying ? speed : 0, flying ? speed01 : 0);
    }
    this.hud.update(realDt, { locked: this.input.locked, playing: flying, power: this.playerControl.power, phase: sim.phase });
    this.renderer.render();
  }

  countdownBanner(left) {
    const shown = Math.ceil(left);
    if (shown > 0 && shown !== this.lastCount) {
      this.lastCount = shown;
      this.hud.banner(String(shown), 'count');
      this.sfx.play('countdown');
    }
  }

  /** 0..1: how much of the wide view a warden gets (full over the water of his crease, fading out beyond it). */
  wardenView(p) {
    if (p.role !== 'warden' || p.mode !== 'fly') return 0;
    const d = this.ctx.pitch.frontDistance(p.pos, p.team);
    const crease = CONFIG.rules.creaseDepth;
    return 1 - smoothstep(crease, crease + CAM.warden.fade, d);
  }

  syncVisuals(dt) {
    const { ctx, effects } = this;
    const sparks = CONFIG.drift.sparkColors;
    for (const r of ctx.riders) {
      this.views.get(r)?.update(r, ctx, ctx.time, dt);
      const tail = () => trailPos.copy(r.pos).addScaledVector(r.forward, -1.8);
      if (r.drift.active) {
        if (r.drift.stage > 0) Math.random() < 0.6 && effects.spark(tail(), r.vel, sparks[r.drift.stage - 1]);
        else if (Math.random() < 0.35) effects.spark(tail(), r.vel, P.paper, 0.18); // dust before the first spark stage
      } else if ((r.boosting || r.turbo.time > 0) && r !== ctx.player && Math.random() < 0.6) {
        effects.trail(tail(), CONFIG.teams[r.team].light, 0.4);
      } else if (r.stall > 0 && Math.random() < 0.5) {
        effects.trail(tail(), P.inkSoft, 0.5); // spluttering broom
      } else if (r.mode === 'bench' && r.pos.distanceToSquared(ctx.pitch.benchSpot(r.team, benchPos)) > 1) {
        effects.trail(r.pos, CONFIG.teams[r.team].light, 0.5, true); // sent off: on the way to the bench
      }
      if (r.mode === 'down' && Math.random() < dt * 10) effects.daze(r.pos, P.highlight); // dizzy stars over a fallen rider
      if (r.mode === 'walk' && r.vel.lengthSq() > 1 && ctx.pitch.inWater(r.pos) && Math.random() < dt * CONFIG.ground.splash) {
        effects.burst(trailPos.set(r.pos.x, ctx.pitch.surfaceAt(r.pos), r.pos.z), [P.shallowsLight, P.paper], { count: 5, speed: 2.5, life: 0.4, gravity: -9 });
      }
    }
    const { comet, glint, stingers, pitch } = ctx;
    const V = this.ballViews;
    V.comet.update(comet, pitch, ctx.time, dt);
    V.glint.update(glint, pitch, ctx.time, dt);
    stingers.forEach((s, i) => {
      V.stingers[i].update(s, pitch, ctx.time, dt);
      if (s.launched) effects.trail(s.pos, s.homingTarget ? P.danger : P.stingerGlow, 0.3, true);
    });
    if (!comet.holder && comet.vel.lengthSq() > 100) effects.trail(comet.pos, P.comet, 0.35, true);
    if (glint.visible && Math.random() < 0.5) effects.trail(glint.pos, P.glint, 0.6);
  }

  /** Rival targets glow red while you carry the Comet inside their crease: no goal from there. */
  updateHoopTints() {
    const { ctx } = this;
    const p = ctx.player;
    for (const team of ctx.pitch.teams) {
      const blocked = !!p && p.hasComet && p.team !== team && ctx.pitch.inCrease(p.pos, team);
      this.world.hoops.setTint(team, blocked ? BLOCKED_TINT : 0);
    }
  }

  /** 0..1: how close a Stinger that is after the player has come. */
  stingerDanger(player) {
    let danger = 0;
    for (const s of this.ctx.stingers) {
      const hunting = s.target === player || s.homingTarget === player || (s.launched && s.launchTeam !== player.team);
      if (hunting) danger = Math.max(danger, clamp(1 - s.pos.distanceTo(player.pos) / 30, 0, 1));
    }
    return player.untouchable ? danger * 0.3 : danger;
  }
}
