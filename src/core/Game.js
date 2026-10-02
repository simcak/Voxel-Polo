import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { createEvents } from './events.js';
import { Input } from './Input.js';
import { loadSettings, saveSettings } from './settings.js';
import { DayClock } from './DayClock.js';
import { clamp, smoothstep } from './math.js';
import { Simulation } from './Simulation.js';
import { Renderer } from '../render/Renderer.js';
import { Quality } from '../render/Quality.js';
import { CameraRig } from '../render/CameraRig.js';
import { Effects } from '../render/Effects.js';
import { RiderView } from '../render/RiderView.js';
import { BeaconView, CometView, MissileViews } from '../render/BallViews.js';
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
import { Online } from '../online/Online.js';
import { Welcome } from '../ui/Welcome.js';
import { FullMap } from '../ui/FullMap.js';
import { OutcomeModal } from '../ui/OutcomeModal.js';
import { Toasts } from '../ui/Toasts.js';
import { Phone } from '../ui/phone/Phone.js';
import { walletApp } from '../ui/phone/WalletApp.js';
import { taxesTab } from '../ui/phone/taxesTab.js';
import { questsApp } from '../ui/phone/QuestsApp.js';
import { inboxApp } from '../ui/phone/InboxApp.js';
import { mapApp } from '../ui/phone/MapApp.js';
import { chatApp } from '../ui/phone/ChatApp.js';
import { DialoguePanel } from '../ui/DialoguePanel.js';
import { PlacePanel, bankPlace } from '../ui/PlacePanel.js';
import { loansTab } from '../ui/phone/loansTab.js';
import { shopPlace } from '../ui/ShopPlace.js';
import { auctionPlace } from '../ui/AuctionView.js';
import { marketApp } from '../ui/phone/MarketApp.js';
import { refreshCountdowns } from '../ui/money.js';
import { cryptoApp } from '../ui/phone/CryptoApp.js';
import { challengePlace } from '../ui/ChallengePlace.js';
import { EmoteWheel } from '../ui/EmoteWheel.js';
import { ChallengeRun } from '../online/ChallengeRun.js';
import { Rings } from '../world/Rings.js';
import { fmt, formatSeconds } from '../core/format.js';
import { WorldPlayers } from '../render/WorldPlayers.js';
import { Pois } from '../world/Pois.js';
import { flightLimits, skinOf } from '../rules/restrictions.js';

const M = CONFIG.match;
const F = CONFIG.flight;
const G = CONFIG.graphics;
const P = CONFIG.palette;
const CAM = CONFIG.camera;
const TX = CONFIG.ui.texts;
const SC = CONFIG.scooter;
const MS = CONFIG.missiles;
const ACTIVE = ['roam', 'countdown', 'play', 'goal', 'foul', 'penalty', 'ending']; // sim phases while a match (or the free flight before it) is on
const STEERING = ['roam', 'play', 'goal', 'foul', 'penalty'];                       // …and while the player steers
// UI states of a panel of the open world (phone, map, shop, dialogue): the mouse is free, but the shared world does not
// stop: no pause, the rider hovers on the spot.
const PANELS = ['phone', 'map', 'shop', 'dialogue', 'outcome'];
const RESUME_GUARD_MS = 400;     // the Esc that unlocked the mouse must not resume the game it paused
const trailPos = new THREE.Vector3();
const benchPos = new THREE.Vector3();

/**
 * The page: renderer, scenery, views, input, camera, HUD, menus and sound around a Simulation.
 * UI states: 'menu' (bots play behind the menu) · 'playing' · 'paused' · 'arrival' (flown into the arena during the
 * free flight: the match menu) · 'over' (end screen) · a panel of the open world: 'phone', 'map', 'shop', 'dialogue'.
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
    this.dayClock = new DayClock(this.settings.daytime);
    this.quality = new Quality();
    this.views = new Map();
    this.world = null;
    this.panels = {};               // kind → { open(arg), close(), onEscape() → true when the panel used the Esc itself }

    // Shared state: the Simulation fills the game part, the page adds its own tools.
    const ctx = (this.ctx = { events: this.events, settings: this.settings, input: this.input, camera: this.renderer.camera });
    this.localSim = new Simulation(ctx);
    this.sim = this.localSim;
    this.ballViews = {
      comet: new CometView(),
      beacons: ctx.beacons.map(() => new BeaconView()),
      missiles: new MissileViews(this.renderer.scene),
    };
    for (const v of [this.ballViews.comet, ...this.ballViews.beacons]) this.renderer.scene.add(...v.objects);
    ctx.typing = new TypingChallenge(this.input, this.events);
    // Ball commands of the player: run here in single-player (a LAN client sends them to the server instead).
    ctx.command = (name, payload) => runCommand(ctx, ctx.player, name, payload);
    this.localCommand = ctx.command;
    this.mirror = new Mirror(ctx);        // a LAN match, when this page came from the LAN server
    this.online = new Online(this);       // the economy and the shared world (a server, the mocks, or offline)
    this.playerControl = new PlayerController(ctx, this.cameraRig);
    this.hud = new Hud(root, ctx, this.playerControl);
    this.menus = new Menus(root, this);
    this.welcome = new Welcome(root, this);
    // The open world: other players, the places of the city, the map (key M).
    this.worldPlayers = new WorldPlayers(this.renderer.scene, ctx, this.online);
    this.pois = new Pois(this.renderer.scene);
    this.fullMap = new FullMap(root, this);
    this.toasts = new Toasts(root, this);
    this.outcome = new OutcomeModal(root, this);
    this.phone = new Phone(root, this, [chatApp(), walletApp({ taxes: taxesTab, loans: loansTab }), questsApp(), inboxApp(), marketApp(), cryptoApp(), mapApp()]);
    this.placePanel = new PlacePanel(root, this, { bank: bankPlace, shop: shopPlace, auction: auctionPlace, challenge: challengePlace });
    this.rings = new Rings(this.renderer.scene);
    this.challenges = new ChallengeRun(this);
    this.emoteWheel = new EmoteWheel(root, this);
    this.dialogue = new DialoguePanel(root, this);
    this.bindOnline();
    this.hud.cityMap.others = () => this.worldPlayers.positions();
    this.place = null;                // the place of the city the player could enter now (Enter)
    this.online.stores.player.on(() => this.refreshPlayerSkin());
    this.ui = 'menu';
    this.mode = 'solo';               // 'solo' (offline training) · 'online' (the shared world) · 'lan'
    this.onlineMatch = null;          // an ONLINE match found by the server: { matchId, settings, prize }
    this.lastCount = null;

    this.events.on('sim:setup', () => this.onSetup());
    this.events.on('phase', ({ phase }) => this.onPhase(phase));
    this.events.on('demo:restart', () => this.ui === 'menu' && this.startDemo());
    this.events.on('ui:key', ({ code }) => CONFIG.controls.keys.interact.includes(code) && this.enterPlace());
    this.bindPlayerEvents();
    this.bindFeedback();
    this.bindInput();
    this.startDemo();
    this.menus.show('menu');
    this.welcome.showIfFirst();
    this.online.ready.then(() => this.autostart());
    // The DevPanel of the mocks: a development build only (dist/ drops it as dead code).
    if (typeof __MOCKS__ !== 'undefined' && __MOCKS__) import('../ui/DevPanel.js').then(({ DevPanel }) => (this.devPanel = new DevPanel(root, this)));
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
    this.mode = 'solo';
    if (this.roams) this.startRoam('city');
    else this.beginMatch();
  }

  /** A local match in the arena, right away. */
  beginMatch() {
    this.setupLocal(false);
  }

  /** Free flight over the land around the arena: from the city, or from the arena after a match. */
  startRoam(from) {
    this.onlineMatch = null;
    this.setupLocal(from);
  }

  setupLocal(roam) {
    this.sfx.unlock();
    saveSettings(this.settings);
    this.useSim(this.localSim);
    const [team] = this.teams;
    // The shared world is the same city for everybody (and the server): built at the default pitch size.
    const pitchSize = roam && this.mode === 'online' ? CONFIG.pitch.defaultSize : this.settings.pitchSize;
    this.localSim.setup({
      teams: this.teams,
      pitchSize,
      arena: this.settings.arena,
      humans: [{ team, role: this.settings.role, index: 0, controller: 'local', name: TX.playerName }],
      roam,
    });
    this.enterPlay();
  }

  // ── The online world ─────────────────────────────────────────────────────

  /** Takes off over the city of the shared world (signed in only): its square, then the phone, shops and the arena. */
  startWorld() {
    if (this.online.status !== 'online') return;
    if (!this.roams) this.settings.arena = CONFIG.world.defaultArena;
    this.welcome.open && this.welcome.done();
    this.mode = 'online';
    this.startRoam('city');
  }

  /**
   * Signed in. A new language needs the page again (every text of the page and the city is built in it): the
   * world starts by itself after the reload.
   */
  afterLogin(locale) {
    this.settings.welcomed = true;
    if (locale !== this.settings.locale) {
      this.settings.locale = locale;
      saveSettings(this.settings);
      try {
        sessionStorage.setItem(CONFIG.server.autostartKey, 'world');
      } catch {
        // without storage the player takes off from the menu
      }
      location.reload();
      return;
    }
    saveSettings(this.settings);
    this.startWorld();
  }

  /**
   * A new language from the pause menu: the server learns it (PATCH /me, texts of content come in it), then the page
   * loads again in it; from the shared world it takes off again by itself.
   */
  async switchLocale(locale) {
    if (locale === this.settings.locale) return;
    if (this.online.status === 'online') await this.online.attempt(this.online.api.patchMe({ locale }));
    this.settings.locale = locale;
    saveSettings(this.settings);
    try {
      if (this.mode === 'online') sessionStorage.setItem(CONFIG.server.autostartKey, 'world');
    } catch {
      // without storage the player takes off from the menu
    }
    location.reload();
  }

  /** After a reload for a new language: straight back into the world. */
  autostart() {
    let flag = null;
    try {
      flag = sessionStorage.getItem(CONFIG.server.autostartKey);
      sessionStorage.removeItem(CONFIG.server.autostartKey);
    } catch {
      return;
    }
    if (flag === 'world') this.startWorld();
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
  }

  /** MatchSettings of an ONLINE match from the choices in the arena. */
  matchSettings() {
    const s = this.settings;
    return { mode: 'ONLINE', arenaId: this.ctx.pitch.arena, pitchSize: s.pitchSize, difficulty: s.difficulty, humansPerTeam: s.humansPerTeam };
  }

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
  }

  onMatchPrize({ matchId, transaction }) {
    if (this.onlineMatch?.matchId !== matchId) return;
    this.onlineMatch.prize = transaction;
    if (this.ui === 'over') this.menus.showPrize(transaction);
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
  }

  /** The host's team, bot, arena and pitch choices are the LAN lobby's options. */
  menuOptionsChanged() {
    const net = this.net;
    if (!net?.isHost || net.lobby?.running) return;
    const s = this.settings;
    net.setOptions({ teams: this.teams, pitchSize: s.pitchSize, arena: s.arena, difficulty: s.difficulty, daytime: s.daytime });
  }

  /** The server started a match (or let this player join one): fly our rider, mirror the rest. */
  startLanMatch(setup, you) {
    if (this.mode !== 'online') this.mode = 'lan';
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

  // ── Panels of the open world ─────────────────────────────────────────────

  get panelOpen() {
    return PANELS.includes(this.ui);
  }

  /** Flying over a city with your rider (the phone, the map and the places of the city work only then). */
  get roaming() {
    return !!this.ctx.player && this.sim.phase === 'roam' && (this.ui === 'playing' || this.panelOpen);
  }

  /** Registers a panel (phone, map, shop, dialogue) by its kind. */
  registerPanel(kind, panel) {
    this.panels[kind] = panel;
  }

  /** Opens a panel while flying over the city: the mouse is freed, nothing pauses. Another open panel closes. */
  openPanel(kind, arg) {
    const panel = this.panels[kind];
    if (!panel || !this.roaming) return false;
    if (this.panelOpen && this.ui !== kind) this.panels[this.ui].close();
    this.ui = kind;
    this.playerControl.interrupt();
    this.input.captureKeys = false;
    this.input.releaseAll();
    this.input.exitLock();
    panel.open(arg);
    return true;
  }

  /** Back to flying from a panel. */
  closePanel() {
    if (!this.panelOpen) return;
    this.panels[this.ui].close();
    this.ui = 'playing';
    document.activeElement?.blur?.();
    this.input.captureKeys = true;
    this.input.requestLock();
  }

  togglePanel(kind) {
    if (this.ui === kind) this.closePanel();
    else this.openPanel(kind);
  }

  /** Closes whatever panel is up without touching the mouse (a match starts, the menu comes back). */
  dropPanel() {
    if (this.panelOpen) this.panels[this.ui].close();
  }

  /** Common part of starting a local or LAN match: HUD on, menus off, mouse captured. */
  enterPlay() {
    this.dropPanel();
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
      this.world = new World(scene, ctx.pitch, this.renderer.lights);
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

  /** The skin of the player's scooter (none while unpaid taxes forbid it, or without a profile). */
  playerSkin() {
    const profile = this.online.profile;
    return profile ? skinOf(profile.skinId, profile.restrictions) : null;
  }

  /** The profile changed (a new skin, restrictions): repaint the player's scooter. */
  refreshPlayerSkin() {
    const p = this.ctx.player;
    if (p && this.views.has(p) && p.skin !== this.playerSkin()) this.buildView(p);
  }

  /** The view of one rider. */
  buildView(rider) {
    const scene = this.renderer.scene;
    if (rider === this.ctx.player) rider.skin = this.playerSkin();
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
  }

  /** Back to the menu. From a LAN match this gives your place to a bot unless `keepSlot`. */
  quitToMenu(keepSlot = false) {
    this.mode = 'solo';
    this.dropPanel();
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
    this.dropPanel();
    // The mocks ran an ONLINE match here in their place: they pay its prize like the server would.
    if (this.onlineMatch && this.online.source.kind === 'mock' && ctx.player) {
      this.online.dev?.reportMatch(this.onlineMatch.matchId, { won: ctx.match.winner === ctx.player.team, goals: ctx.player.stats.goals });
    }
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
    for (const type of ['missile:hit', 'knockdown', 'rider:fell']) events.on(type, ({ rider }) => interrupt(rider));
    events.on('knock', ({ victim }) => interrupt(victim));
    events.on('foul', ({ fouler }) => interrupt(fouler));
    events.on('goal:denied', ({ team }) => this.world?.goals.flash(team));
    events.on('penalty:start', () => this.playerControl.interrupt()); // a penalty shot stops whatever you were typing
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
    events.on('beacon:spawn', ({ beacon }) => live() && ctx.player?.roleCfg.missiles && near(beacon.pos, ctx.player) && sfx.play('beacon'));
    events.on('beacon:claim', ({ rider, beacon }) => {
      effects.burst(beacon.pos, [P.beacon, P.beaconCore], { count: 14, speed: 5, life: 0.5, gravity: 0 });
      if (mine(rider)) sfx.play('beacon');
    });
    events.on('missile:load', ({ rider, success }) => mine(rider) && sfx.play(success ? 'load' : 'typeBad'));
    events.on('missile:fire', ({ rider, missile }) => {
      if (missile) effects.burst(missile.pos, [P.missileFlame, P.smoke], { count: 10, speed: 4, life: 0.35, gravity: 0 });
      if (near(rider.pos, rider)) sfx.play('launch');
      shake(rider, 0.25);
    });
    events.on('missile:hit', ({ rider, pos }) => {
      effects.burst(pos, [P.missileFlame, P.danger, P.paper, P.inkSoft], { count: 26, speed: 9, life: 0.6, gravity: -3 });
      if (near(rider.pos, rider)) sfx.play('blast');
      shake(rider, 1);
    });
    events.on('missile:blast', ({ pos }) => {
      effects.burst(pos, [P.smoke, P.missileFlame], { count: 12, speed: 5, life: 0.5, gravity: 0 });
      if (near(pos, null)) sfx.play('fizzle');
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
      effects.burst(pos, [P.goal, P.paper], { count: Math.min(24, 4 + strength), speed: 3 + strength * 0.3, life: 0.4, gravity: 0 });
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
    events.on('goal:denied', ({ goal }) => {
      effects.burst(ctx.comet.pos, [P.goalBlocked, P.paper], { count: 20, speed: 6, life: 0.5, gravity: 0 });
      if (near(goal.pos, null)) sfx.play('denied');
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
    events.on('goal', ({ team }) => {
      const T = CONFIG.teams[team];
      effects.burst(ctx.comet.pos, [T.color, T.light, P.paper, P.accent], { count: 120, speed: 16, life: 1.8, gravity: -7 });
      this.world?.celebrate(team, M.goalCelebration + 1);
      if (live()) sfx.play('goal');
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
      const K = CONFIG.controls.keys;
      if (K.pause.includes(code)) {
        if (this.emoteWheel.open) this.emoteWheel.hide();
        else if (this.panelOpen) {
          if (!this.panels[this.ui].onEscape?.()) this.closePanel();
        } else if (this.ui === 'playing') this.pause();
        else if (this.ui === 'arrival') this.keepFlying();
        else if (this.ui === 'paused' && performance.now() - this.pausedAt > RESUME_GUARD_MS) this.resume();
        return;
      }
      for (const kind of ['phone', 'map']) if (K[kind].includes(code)) this.togglePanel(kind);
      this.events.emit('ui:key', { code, roaming: this.roaming, ui: this.ui });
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
      this.emoteWheel.update(); // takes the mouse while picking, so the scooter does not turn
      ctx.typing.update(realDt);
      if (steering && sim.phase === 'countdown') this.playerControl.updateCountdown(realDt);
      else if (steering && STEERING.includes(sim.phase)) this.playerControl.update(realDt);
      else if (p && (this.ui === 'arrival' || this.panelOpen)) this.playerControl.hover();
      else if (p) this.playerControl.idle();
      else this.input.takeMouseDelta();
      sim.step(realDt, this.typingScale());
    }
    this.online.update(realDt);
    this.updateWorld(realDt);
    if (steering && sim.phase === 'countdown') this.countdownBanner(sim.countdownLeft);
    this.watchArrival();
    if (this.ui === 'arrival') this.menus.updateArrival();

    const speed = p ? p.vel.length() : 0;
    const speed01 = clamp((speed - F.cruiseSpeed) / (F.boostSpeed - F.cruiseSpeed), 0, 1);
    if (running) {
      const pen = sim.penalty;
      if ((['playing', 'paused', 'arrival'].includes(this.ui) || this.panelOpen) && p && ACTIVE.includes(sim.phase)) {
        if (pen && p.frozen) this.cameraRig.watch(pen.shooter, ctx.pitch.attackedGoal(pen.team), realDt);
        else this.cameraRig.follow(p, realDt, speed01, this.wardenView(p), ctx.pitch);
      } else {
        this.cameraRig.orbit(realDt);
      }
      this.syncVisuals(realDt);
    }

    const flying = this.ui === 'playing' && !!p;
    ctx.danger = flying ? this.missileDanger(p) : 0;
    this.sfx.ambience(flying ? speed / F.boostSpeed : 0, ctx.danger);
    if (running && this.world) {
      this.updateGoalTints();
      const own = this.ui === 'playing' || this.ui === 'paused' || this.panelOpen ? p : null;
      this.world.update(realDt, ctx.camera, {
        dayTime: this.dayTime(realDt),
        shooterTeam: own?.hasComet ? p.team : null,
        focus: own?.pos ?? null,
        detail: this.quality.update(realDt, this.settings.detail),
      });
      this.effects.update(realDt * sim.timeScale(), flying ? speed : 0, flying ? speed01 : 0);
    }
    this.hud.update(realDt, { locked: this.input.locked, playing: flying, power: this.playerControl.power, phase: sim.phase });
    this.renderer.render();
  }

  /** The open world around the player: other players, the places, the one to enter, the map and the restrictions. */
  updateWorld(dt) {
    const { ctx } = this;
    const p = ctx.player;
    const shared = this.mode === 'online' && this.sim === this.localSim && this.sim.phase === 'roam' && !!ctx.pitch.region;
    const world = this.online.stores.world.get();
    const here = shared && world.worldId === ctx.pitch.arena;
    const time = performance.now() / 1000;
    this.worldPlayers.update(dt, time, here);
    this.pois.set(here ? world.pois : [], here ? world.auctions : [], here ? ctx.pitch.region : null, ctx.pitch.arena);
    this.pois.update(time, ctx.camera, here);
    this.rings.set(here ? world.challenges : []);
    this.challenges.update(dt, here && (this.ui === 'playing' || this.panelOpen));
    const run = this.challenges.status();
    this.rings.update(time, run && { challengeId: this.challenges.run.challengeId, next: run.rings }, here);
    this.hud.challenge(run && {
      label: run.label, countdown: run.countdown,
      time: fmt(CONFIG.ui.challenge.time, { time: formatSeconds(run.clock, CONFIG.locale.current), limit: formatSeconds(run.limit, CONFIG.locale.current) }),
      rings: fmt(CONFIG.ui.challenge.rings, { n: run.rings, of: run.of }),
    });
    if (p) p.limits = shared ? flightLimits(this.online.restrictions) : null; // the arena ignores them
    this.place = here && p && this.ui === 'playing' ? this.pois.nearest(p.pos, 0) : null; // any speed: the prompt says to slow down
    this.hud.prompt(this.place, !!this.place && !this.placeReachable());
    if (this.ui === 'map') this.fullMap.update(time);
    if (this.ui === 'phone') this.phone.update();
    if (this.ui === 'shop') refreshCountdowns(this.placePanel.node);
    this.hud.phoneShown(this.roaming && this.online.status === 'online');
  }

  /** Messages, notifications and errors of the online part as toasts; a toast opens what it is about. */
  bindOnline() {
    const { events } = this;
    const open = (app, data) => () => (this.roaming ? this.openPanel('phone', { app, data }) : null);
    events.on('online:message', ({ message }) => this.toasts.show({ kind: 'INFO', title: message.sender, body: message.subject }, open('inbox', { messageId: message.id })));
    events.on('online:notification', ({ notification }) => {
      const target = { TAX: open('wallet', { tab: 'taxes' }), AUCTION: open('market', { tab: 'auctions' }), REWARD: open('wallet') }[notification.kind] ?? null;
      this.toasts.show(notification, target);
    });
    events.on('world:interact', ({ poi }) => this.interact(poi));
    events.on('online:matchFound', (found) => this.onMatchFound(found));
    events.on('online:matchPrize', (prize) => this.onMatchPrize(prize));
    events.on('online:error', ({ error }) => this.toasts.show({ kind: 'WARNING', title: CONFIG.ui.errors[error.code] ?? CONFIG.ui.errors.INTERNAL }));
    this.online.stores.inbox.on(() => this.hud.phoneBadge(this.phoneBadge()));
    this.online.stores.player.on(() => this.hud.phoneBadge(this.phoneBadge()));
  }

  /** Entering a place of the city: a person to talk to, a puzzle, a shop, a bank, an auction, a challenge. */
  interact(poi) {
    const world = this.online.stores.world.get();
    if (poi.kind === 'NPC') this.openPanel('dialogue', { npcId: poi.refId, title: poi.label });
    else if (poi.kind === 'LOGIC') {
      const challenge = world.challenges.find((c) => c.id === poi.refId);
      // CONTRACT-REQUEST: docs/contract-requests/frontend-logic-challenge.md (Challenge.scenarioId)
      if (challenge?.scenarioId) this.openPanel('dialogue', { scenarioId: challenge.scenarioId, title: poi.label });
    } else if (['SHOP', 'CRAFTING', 'BANK', 'AUCTION', 'QUEST'].includes(poi.kind)) this.openPanel('shop', { poi });
    else this.events.emit(`world:enter:${poi.kind.toLowerCase()}`, { poi });
  }

  /** New things in the phone (unresolved messages, unpaid taxes), shown on its HUD icon. */
  phoneBadge() {
    if (this.online.status !== 'online') return 0;
    return this.online.stores.inbox.get().messages.filter((m) => !m.resolved).length + (this.online.restrictions.length ? 1 : 0);
  }

  /** Slow enough to go into the place in front of you. */
  placeReachable() {
    return !!this.place && this.ctx.player.vel.length() <= CONFIG.poi.interact.maxSpeed;
  }

  /** Enter: into the place in front of you (a shop, a person, a bank, a challenge…). */
  enterPlace() {
    if (this.ui !== 'playing' || !this.placeReachable()) return;
    this.events.emit('world:interact', { poi: this.place });
  }

  /** The time of day: our own clock, or on the LAN the server's (everyone sees the same sky). */
  dayTime(realDt) {
    if (this.inLan && this.mirror.dayTime !== null) return this.mirror.dayTime;
    this.dayClock.set(this.settings.daytime);
    this.dayClock.advance(realDt);
    return this.dayClock.time;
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
      const tail = () => this.exhaust(r, trailPos);
      if (r.drift.active) {
        if (r.drift.stage > 0) Math.random() < 0.6 && effects.spark(tail(), r.vel, sparks[r.drift.stage - 1]);
        else if (Math.random() < 0.35) effects.spark(tail(), r.vel, P.paper, 0.18); // dust before the first spark stage
      } else if ((r.boosting || r.turbo.time > 0) && r !== ctx.player && Math.random() < SC.exhaust) {
        effects.trail(tail(), CONFIG.teams[r.team].light, 0.4);
      } else if (r.stall > 0 && Math.random() < 0.5) {
        effects.trail(tail(), P.inkSoft, 0.5); // spluttering jets
      } else if (r.mode === 'bench' && r.pos.distanceToSquared(ctx.pitch.benchSpot(r.team, benchPos)) > 1) {
        effects.trail(r.pos, CONFIG.teams[r.team].light, 0.5, true); // sent off: on the way to the bench
      }
      if (r.mode === 'down' && Math.random() < dt * 10) effects.daze(r.pos, P.highlight); // dizzy stars over a fallen rider
      if (r.mode === 'walk' && r.vel.lengthSq() > 1 && ctx.pitch.inWater(r.pos) && Math.random() < dt * CONFIG.ground.splash) {
        effects.burst(trailPos.set(r.pos.x, ctx.pitch.surfaceAt(r.pos), r.pos.z), [P.shallowsLight, P.paper], { count: 5, speed: 2.5, life: 0.4, gravity: -9 });
      }
    }
    const { comet, beacons, missiles, pitch } = ctx;
    const V = this.ballViews;
    V.comet.update(comet, pitch, ctx.time, dt);
    beacons.forEach((b, i) => V.beacons[i].update(b, ctx.time));
    V.missiles.update(missiles, pitch);
    for (const m of missiles) effects.trail(m.pos, m.target ? P.smoke : P.inkSoft, MS.trail, true);
    if (!comet.holder && comet.vel.lengthSq() > 100) effects.trail(comet.pos, P.comet, 0.35, true);
  }

  /** Where the exhaust of a rider's rear jets comes out (between the two nozzles). */
  exhaust(r, out) {
    const [, y, z] = SC.jets.rear[0]; // the nozzles sit side by side: the puffs come from between them
    const s = G.riderScale;
    return out.copy(r.pos).addScaledVector(r.up, y * s).addScaledVector(r.forward, z * s);
  }

  /** The rival goal glows red while you carry the Comet inside its crease: no goal from there. */
  updateGoalTints() {
    const { ctx } = this;
    const p = ctx.player;
    for (const team of ctx.pitch.teams) {
      const blocked = !!p && p.hasComet && p.team !== team && ctx.pitch.inCrease(p.pos, team);
      this.world.goals.setTint(team, blocked ? CONFIG.pitch.goalLook.blockedTint : 0);
    }
  }

  /** 0..1: how close a rival missile chasing the player has come. */
  missileDanger(player) {
    let danger = 0;
    for (const m of this.ctx.missiles) {
      if (m.team === player.team) continue;
      const after = m.target === player ? 1 : MS.alarm.stray;
      danger = Math.max(danger, after * clamp(1 - m.pos.distanceTo(player.pos) / MS.alarm.range, 0, 1));
    }
    return danger;
  }
}
