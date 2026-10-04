import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { createEvents } from './events.js';
import { bindFeedback } from './feedback.js';
import { arenaPart } from './game/arena.js';
import { panelsPart } from './game/panels.js';
import { worldPart } from './game/world.js';
import { Input } from './Input.js';
import { loadSettings, saveSettings } from './settings.js';
import { DayClock } from './DayClock.js';
import { clamp, smoothstep } from './math.js';
import { fmt } from './format.js';
import { Simulation } from './Simulation.js';
import { Renderer } from '../render/Renderer.js';
import { Quality } from '../render/Quality.js';
import { CameraRig } from '../render/CameraRig.js';
import { Effects } from '../render/Effects.js';
import { RiderView } from '../render/RiderView.js';
import { BeaconView, CometView, MissileViews } from '../render/BallViews.js';
import { World } from '../world/World.js';
import { arenaMatch } from '../world/Pitch.js';
import { TypingChallenge } from '../control/TypingChallenge.js';
import { PlayerController } from '../control/PlayerController.js';
import { runCommand } from '../control/commands.js';
import { Hud } from '../ui/Hud.js';
import { Menus } from '../ui/Menus.js';
import { keysFor } from '../ui/text.js';
import { Sfx } from '../audio/Sfx.js';
import { Mirror } from '../net/Mirror.js';
import { NetClient } from '../net/NetClient.js';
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
import { ArenaPanel } from '../ui/ArenaPanel.js';
import { NameTags } from '../ui/NameTags.js';
import { PlacePanel, bankPlace } from '../ui/PlacePanel.js';
import { loansTab } from '../ui/phone/loansTab.js';
import { shopPlace } from '../ui/ShopPlace.js';
import { auctionPlace } from '../ui/AuctionView.js';
import { marketApp } from '../ui/phone/MarketApp.js';
import { cryptoApp } from '../ui/phone/CryptoApp.js';
import { badgesApp } from '../ui/phone/BadgesApp.js';
import { challengePlace } from '../ui/ChallengePlace.js';
import { EmoteWheel } from '../ui/EmoteWheel.js';
import { ChallengeRun } from '../online/ChallengeRun.js';
import { Rings } from '../world/Rings.js';
import { WorldPlayers } from '../render/WorldPlayers.js';
import { Pois } from '../world/Pois.js';
import { skinOf } from '../rules/restrictions.js';
import { teamKit } from '../rules/kits.js';

const F = CONFIG.flight;
const G = CONFIG.graphics;
const P = CONFIG.palette;
const CAM = CONFIG.camera;
const TX = CONFIG.ui.texts;
const SC = CONFIG.scooter;
const MS = CONFIG.missiles;
const ACTIVE = ['roam', 'countdown', 'play', 'goal', 'foul', 'penalty', 'ending']; // sim phases while riding around or a match is on
const STEERING = ['roam', 'play', 'goal', 'foul', 'penalty'];                       // …and while the player steers
const RESUME_GUARD_MS = 400;     // the Esc that unlocked the mouse must not resume the game it paused
const trailPos = new THREE.Vector3();
const benchPos = new THREE.Vector3();

/**
 * The page: renderer, scenery, views, input, camera, HUD, menus and sound around a Simulation.
 * UI states: 'menu' (bots play behind the menu) · 'playing' · 'paused' · a panel of the open world: 'phone', 'map',
 * 'shop', 'dialogue', 'outcome'. Riding around the city and the matches of its arena are both 'playing': a match only
 * changes who owns the game state in `ctx`, the local Simulation (riding around, practice) or the Mirror of a match
 * the server runs (net/).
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
    this.mirror = new Mirror(ctx);        // a match of the arena the server runs
    this.net = null;                      // its channel on the realtime connection (once the source is known)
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
    this.phone = new Phone(root, this, [chatApp(), walletApp({ taxes: taxesTab, loans: loansTab }), questsApp(), inboxApp(), marketApp(), cryptoApp(), badgesApp(), mapApp()]);
    this.placePanel = new PlacePanel(root, this, { bank: bankPlace, shop: shopPlace, auction: auctionPlace, challenge: challengePlace });
    this.rings = new Rings(this.renderer.scene);
    this.challenges = new ChallengeRun(this);
    this.emoteWheel = new EmoteWheel(root, this);
    this.dialogue = new DialoguePanel(root, this);
    this.arenaPanel = new ArenaPanel(root, this);
    this.nameTags = new NameTags(root);
    this.bindOnline();
    this.hud.cityMap.others = () => this.worldPlayers.positions();
    this.place = null;                // the place of the city the player could enter now (Enter)
    this.online.stores.player.on(() => this.refreshPlayerSkin());
    this.ui = 'menu';
    this.shared = false;              // riding around the shared world of the server (else the city offline)
    this.playing = null;              // a match of the arena: { kind: 'practice' | 'standIn' | 'server', matchId }
    this.arenaRole = Object.keys(CONFIG.roles)[0]; // the role picked in the arena for the next match
    this.arenaResult = null;          // the last match, shown in the arena's panel for a while
    this.arenaClock = null;           // { startsIn, at }: the countdown of the line-up, counted down here
    this.lastCount = null;

    this.events.on('sim:setup', () => this.onSetup());
    this.events.on('phase', ({ phase }) => this.onPhase(phase));
    this.events.on('demo:restart', () => this.ui === 'menu' && this.startDemo());
    this.events.on('ui:key', ({ code, wheel }) => this.arenaKey(code, wheel) || (CONFIG.controls.keys.interact.includes(code) && this.enterPlace()));
    this.bindPlayerEvents();
    bindFeedback(this);
    this.bindInput();
    this.startDemo();
    this.menus.show('menu');
    this.welcome.showIfFirst();
    this.online.ready.then(() => {
      this.net = new NetClient(this.online.realtime);
      this.connectMatches();
      this.autostart();
    });
    // The DevPanel of the mocks: a development build only (dist/ drops it as dead code).
    if (typeof __MOCKS__ !== 'undefined' && __MOCKS__) import('../ui/DevPanel.js').then(({ DevPanel }) => (this.devPanel = new DevPanel(root, this)));
    this.last = performance.now();
    requestAnimationFrame((t) => this.frame(t));
  }

  // ── Match lifecycle ──────────────────────────────────────────────────────

  /** Bots only, behind the menu: the match of the arena picked in the menu. */
  startDemo() {
    this.useSim(this.localSim);
    this.localSim.setup({ ...arenaMatch(this.settings.arena), demo: true });
  }

  /** Riding around the city: from its square, or on from `at` { pos, yaw, pitch, vel }. */
  startRoam(at = null) {
    this.playing = null;
    this.sfx.unlock();
    saveSettings(this.settings);
    this.useSim(this.localSim);
    this.localSim.setupRoam({ arena: this.settings.arena, at, name: TX.playerName });
    this.enterPlay();
  }

  /** Switches between the local simulation and the mirror of a match of the server. */
  useSim(sim) {
    if (this.sim !== sim) this.sim.active = false;
    this.sim = sim;
    sim.activate();
  }

  /** Riding around or a match begins: HUD on, menus and panels off, mouse captured. */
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
    if (phase === 'over') this.matchOver();
    if (this.ui !== 'playing' && this.ui !== 'paused') return;
    if (phase === 'play' && this.lastCount !== 'go') {
      this.lastCount = 'go';
      this.hud.banner(TX.go, 'go');
      this.sfx.play('whistle');
    }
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

  /** Back to the menu: out of the line-up or the match first (a bot takes over), out of the world. */
  quitToMenu() {
    if (this.arenaSeat || (this.playing && this.playing.kind !== 'practice')) this.online.arenaLeave();
    this.playing = null;
    this.ctx.remote = false;
    this.ctx.command = this.localCommand;
    this.shared = false;
    this.dropPanel();
    this.input.exitLock();
    this.input.captureKeys = false;
    this.hud.hide();
    this.ui = 'menu';
    this.startDemo();
    this.menus.show('menu');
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

  bindInput() {
    const { input } = this;
    input.onLockChange = (locked) => {
      if (!locked && this.ui === 'playing') this.pause();
    };
    // A Linux touchpad went quiet while keys were held: the tip comes once ever.
    input.onTouchpadQuiet = () => {
      if (this.settings.touchpadTip) return;
      this.settings.touchpadTip = true;
      saveSettings(this.settings);
      const T = CONFIG.ui.tips.touchpad;
      this.toasts.show({ kind: 'INFO', title: T.title, body: fmt(T.body, { key: keysFor('cruise') }) });
    };
    input.onKey = (code) => {
      const K = CONFIG.controls.keys;
      if (K.pause.includes(code)) {
        if (this.emoteWheel.open) this.emoteWheel.hide();
        else if (this.panelOpen) {
          if (!this.panels[this.ui].onEscape?.()) this.closePanel();
        } else if (this.ui === 'playing') this.pause();
        else if (this.ui === 'paused' && performance.now() - this.pausedAt > RESUME_GUARD_MS) this.resume();
        return;
      }
      const wheel = this.emoteWheel.open; // a digit picks an emote then, not a role in the arena
      for (const kind of ['phone', 'map']) if (K[kind].includes(code)) this.togglePanel(kind);
      this.events.emit('ui:key', { code, roaming: this.roaming, ui: this.ui, wheel });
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
    const realDt = Math.min(G.maxFrameStep, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    this.tick(realDt);
    this.input.endFrame();
  }

  /** In this page only: optional slow motion while typing (a match of the server never slows down for one player). */
  typingScale() {
    return this.ctx.typing.active && CONFIG.typing.slowMo < 1 && this.sim === this.localSim ? CONFIG.typing.slowMo : 1;
  }

  tick(realDt) {
    const { ctx, sim } = this;
    const p = ctx.player;
    // A match of the server goes on while you look at the pause menu; a local one waits.
    const running = this.ui !== 'paused' || sim !== this.localSim;
    const steering = this.ui === 'playing' && !!p;
    if (running) {
      this.emoteWheel.update(); // takes the mouse while picking, so the scooter does not turn
      ctx.typing.update(realDt);
      if (steering && sim.phase === 'countdown') this.playerControl.updateCountdown(realDt);
      else if (steering && STEERING.includes(sim.phase)) this.playerControl.update(realDt);
      else if (p && this.panelOpen) this.playerControl.hover();
      else if (p) this.playerControl.idle();
      else this.input.takeMouseDelta();
      sim.step(realDt, this.typingScale());
    }
    this.online.update(realDt);
    this.updateWorld(realDt);
    if (steering && sim.phase === 'countdown') this.countdownBanner(sim.countdownLeft);

    const speed = p ? p.vel.length() : 0;
    const speed01 = clamp((speed - F.cruiseSpeed) / (F.boostSpeed - F.cruiseSpeed), 0, 1);
    if (running) {
      const pen = sim.penalty;
      if ((['playing', 'paused'].includes(this.ui) || this.panelOpen) && p && ACTIVE.includes(sim.phase)) {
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
      const quality = this.quality.update(realDt, this.settings.quality);
      this.applyQuality(quality);
      this.world.update(realDt, ctx.camera, {
        dayTime: this.dayTime(realDt),
        shooterTeam: own?.hasComet ? p.team : null,
        focus: own?.pos ?? null,
        detail: quality.cityDetail,
      });
      this.effects.update(realDt * sim.timeScale(), flying ? speed : 0, flying ? speed01 : 0);
    }
    this.hud.update(realDt, { locked: this.input.locked, playing: flying, power: this.playerControl.power, phase: sim.phase });
    const tags = this.inArenaMatch ? [...this.worldPlayers.tags(), ...this.mirror.tags()] : this.worldPlayers.tags();
    this.nameTags.update(ctx.camera, tags, this.hud.visible);
    this.renderer.render();
  }

  /**
   * The time of day, one sky for everybody: a match's from the server, else the shared world's (its snapshots), else
   * (riding the city alone, the menu) our own clock in the mode of the settings.
   */
  dayTime(realDt) {
    if (this.inArenaMatch && this.mirror.dayTime !== null) return this.mirror.dayTime;
    if (this.shared && this.online.dayTime !== null) return this.online.dayTime;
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

  /** A level of CONFIG.quality: resolution, view distance, crowd, particles, sky, other players (when it changes). */
  applyQuality(q) {
    if (q === this.shownQuality && this.world === this.qualityWorld) return;
    this.shownQuality = q;
    this.qualityWorld = this.world;
    this.renderer.setScale(q.renderScale * Math.min(window.devicePixelRatio || 1, q.maxPixelRatio));
    this.world.applyQuality(q, this.renderer.camera);
    this.effects.setLimit(q.particles);
    this.worldPlayers.reach = q.players;
    this.nameTags.reach = q.players;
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
    const T = CONFIG.feedback.trails;
    for (const r of ctx.riders) {
      this.views.get(r)?.update(r, ctx, ctx.time, dt);
      const tail = () => this.exhaust(r, trailPos);
      if (r.drift.active) {
        if (r.drift.stage > 0) Math.random() < T.sparkChance && effects.spark(tail(), r.vel, sparks[r.drift.stage - 1]);
        else if (Math.random() < T.dust.chance) effects.spark(tail(), r.vel, P.paper, T.dust.life); // dust before the first spark stage
      } else if ((r.boosting || r.turbo.time > 0) && r !== ctx.player && Math.random() < SC.exhaust) {
        effects.trail(tail(), teamKit(r.team).light, T.boost);
      } else if (r.stall > 0 && Math.random() < T.stall.chance) {
        effects.trail(tail(), P.inkSoft, T.stall.life); // spluttering jets
      } else if (r.mode === 'bench' && r.pos.distanceToSquared(ctx.pitch.benchSpot(r.team, benchPos)) > 1) {
        effects.trail(r.pos, teamKit(r.team).light, T.bench, true); // sent off: on the way to the bench
      }
      if (r.mode === 'down' && Math.random() < dt * T.dazeRate) effects.daze(r.pos, P.highlight); // dizzy stars over a fallen rider
      if (r.mode === 'walk' && r.vel.lengthSq() > 1 && ctx.pitch.inWater(r.pos) && Math.random() < dt * CONFIG.ground.splash) {
        effects.burst(trailPos.set(r.pos.x, ctx.pitch.surfaceAt(r.pos), r.pos.z), [P.shallowsLight, P.paper], CONFIG.feedback.bursts.splash);
      }
    }
    const { comet, beacons, missiles, pitch } = ctx;
    const V = this.ballViews;
    V.comet.update(comet, pitch, ctx.time, dt);
    beacons.forEach((b, i) => V.beacons[i].update(b, ctx.time));
    V.missiles.update(missiles, pitch);
    for (const m of missiles) effects.trail(m.pos, m.target ? P.smoke : P.inkSoft, MS.trail, true);
    if (!comet.holder && comet.vel.length() > T.comet.minSpeed) effects.trail(comet.pos, P.comet, T.comet.life, true);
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

// The rest of the page, by responsibility (core/game/): the online world, the arena, panels.
for (const part of [worldPart, arenaPart, panelsPart]) Object.defineProperties(Game.prototype, Object.getOwnPropertyDescriptors(part));
