import * as THREE from 'three';
import { CONFIG, useLocale } from '../config.js';
import { createEvents } from './events.js';
import { bindFeedback } from './feedback.js';
import { matchPart } from './game/match.js';
import { netPart } from './game/net.js';
import { Input } from './Input.js';
import { loadSettings, localizeName, saveSettings } from './settings.js';
import { DayClock } from './DayClock.js';
import { DEG, clamp, smoothstep } from './math.js';
import { fmt } from './format.js';
import { Simulation } from './Simulation.js';
import { Renderer } from '../render/Renderer.js';
import { Quality, gpuName } from '../render/Quality.js';
import { CameraRig } from '../render/CameraRig.js';
import { Effects } from '../render/Effects.js';
import { Trails } from '../render/Trails.js';
import { RiderView } from '../render/RiderView.js';
import { BeaconView, CometView, MissileViews } from '../render/BallViews.js';
import { ShotMarker } from '../render/ShotMarker.js';
import { World } from '../world/World.js';
import { TypingChallenge } from '../control/TypingChallenge.js';
import { PlayerController } from '../control/PlayerController.js';
import { runCommand } from '../control/commands.js';
import { Hud } from '../ui/Hud.js';
import { Menus } from '../ui/Menus.js';
import { keysFor } from '../ui/text.js';
import { Sfx } from '../audio/Sfx.js';
import { Mirror } from '../net/Mirror.js';
import { Toasts } from '../ui/Toasts.js';
import { NameTags } from '../ui/NameTags.js';
import { applyDomTexts } from '../ui/i18n.js';
import { slotName } from '../net/protocol.js';
import { PerfMeter } from '../ui/PerfMeter.js';
import { teamKit } from '../rules/kits.js';

const F = CONFIG.flight;
const G = CONFIG.graphics;
const P = CONFIG.palette;
const CAM = CONFIG.camera;
const TX = CONFIG.ui.texts;
const SC = CONFIG.scooter;
const MS = CONFIG.missiles;
const ACTIVE = ['roam', 'countdown', 'play', 'goal', 'foul', 'penalty', 'ending']; // sim phases while a match (or a free flight) is on
const STEERING = ['roam', 'play', 'goal', 'foul', 'penalty'];                       // …and while the player steers
const RESUME_GUARD_MS = 400;     // the Esc that unlocked the mouse must not resume the game it paused
const trailPos = new THREE.Vector3();
const benchPos = new THREE.Vector3();
const shadowCenter = new THREE.Vector3();

/**
 * The page: renderer, scenery, views, input, camera, HUD, menus and sound around a Simulation.
 * UI states: 'menu' (bots play behind the menu) · 'playing' · 'paused' · 'over' (the end screen). A match only changes
 * who owns the game state in `ctx`: the local Simulation (SOLO) or the Mirror of a match the server runs (net/).
 */
export class Game {
  constructor(root) {
    this.root = root;
    this.settings = loadSettings();
    this.events = createEvents();
    this.renderer = new Renderer(root.querySelector('#stage'), G.pixelSize);
    this.input = new Input(this.renderer.canvas);
    this.effects = new Effects(this.renderer.scene, this.renderer.camera, this.renderer.renderer);
    this.trails = new Trails(this.renderer.scene);
    this.cameraRig = new CameraRig(this.renderer.camera);
    this.sfx = new Sfx(this.settings.volume);
    this.dayClock = new DayClock(this.settings.daytime);
    this.quality = new Quality(gpuName(this.renderer.renderer.getContext()));
    this.views = new Map();
    this.world = null;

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
    this.shotMarker = new ShotMarker();
    this.renderer.scene.add(this.shotMarker.object);
    ctx.typing = new TypingChallenge(this.input, this.events);
    // Ball commands of the player: run here in single-player (a LAN client sends them to the server instead).
    ctx.command = (name, payload) => runCommand(ctx, ctx.player, name, payload);
    this.localCommand = ctx.command;
    this.mirror = new Mirror(ctx);        // a match the server runs (LAN, ONLINE)
    this.net = null;                      // the connection to the server (core/game/net.js), when the page has one
    this.connectNet();
    this.playerControl = new PlayerController(ctx, this.cameraRig);
    this.hud = new Hud(root, ctx, this.playerControl);
    this.menus = new Menus(root, this);
    this.toasts = new Toasts(root, this);
    this.nameTags = new NameTags(root);
    this.perf = new PerfMeter(root, this.renderer.renderer);
    this.ui = 'menu';
    this.mode = 'solo';                   // the kind of the match being played or just over: 'solo' | 'lan' | 'online'
    this.lastCount = null;

    this.events.on('sim:setup', () => this.onSetup());
    this.events.on('phase', ({ phase }) => this.onPhase(phase));
    this.events.on('demo:restart', () => this.ui === 'menu' && this.startDemo());
    this.bindPlayerEvents();
    bindFeedback(this);
    this.bindInput();
    this.startDemo();
    this.menus.show('menu');
    this.last = performance.now();
    requestAnimationFrame((t) => this.frame(t));
  }

  // ── Match lifecycle ──────────────────────────────────────────────────────

  /** Bots only, behind the menu: the SOLO match picked in the menu. */
  startDemo() {
    this.useSim(this.localSim);
    this.localSim.setup({ ...this.soloMatch(), demo: true });
  }

  /** Switches between the local simulation and the mirror of a match of the server. */
  useSim(sim) {
    if (this.sim !== sim) this.sim.active = false;
    this.sim = sim;
    sim.activate();
  }

  /** A match (or a free flight) begins: HUD on, menus off, mouse captured. */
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
      this.effects.ground = (p) => ctx.pitch.surfaceAt(p);
      this.renderer.camera.far = this.world.arena.view?.far ?? G.far;
      this.renderer.camera.updateProjectionMatrix();
    }
    for (const view of this.views.values()) scene.remove(...view.objects);
    this.views.clear();
    for (const r of ctx.riders) this.buildView(r);
    this.trails.setup(ctx.riders);
    this.syncVisuals(0);
    this.hud.setup();
    if (ctx.player) this.cameraRig.snapTo(ctx.player);
  }

  /** The view of one rider. */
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
  }

  /** Back to the menu: out of a match of the server first (a bot takes over the rider). */
  quitToMenu() {
    this.leaveNetMatch();
    this.showMenu();
  }

  /** The menu (on the page it was left on), bots playing behind it. */
  showMenu() {
    this.input.exitLock();
    this.input.captureKeys = false;
    this.hud.hide();
    this.ui = 'menu';
    this.startDemo();
    this.menus.show('menu');
  }

  /**
   * A new language: every text of the page is written in it again, the menus, the HUD, the riders' names and the
   * signs in the arena; the match (or the menu behind it) goes on.
   */
  switchLocale(locale) {
    if (locale === this.settings.locale) return;
    this.settings.locale = useLocale(locale);
    localizeName(this.settings);
    saveSettings(this.settings);
    applyDomTexts();
    this.renameRiders();
    this.menus.retext();
    this.hud.retext();
    this.world?.retext();
  }

  /** The player and the bots of this page's own match get their names in the language of the page (the server names its own). */
  renameRiders() {
    if (this.sim !== this.localSim) return;
    for (const r of this.ctx.riders) {
      if (r.controller === 'local') r.name = TX.playerName;
      else if (r.controller === 'ai') r.name = slotName(r.slot.role, r.slot.index);
    }
  }

  // ── Event wiring ─────────────────────────────────────────────────────────

  /** Whatever happens to the player's rider stops a typed action in progress. */
  bindPlayerEvents() {
    const { ctx, events } = this;
    const interrupt = (rider) => rider && rider === ctx.player && this.playerControl.interrupt();
    events.on('goal', () => this.playerControl.interrupt({ keepBeacon: true })); // a beacon being typed survives a goal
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
      if (!K.pause.includes(code)) return;
      if (this.ui === 'playing') this.pause();
      else if (this.ui === 'paused' && performance.now() - this.pausedAt > RESUME_GUARD_MS) this.resume();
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
    const interval = now - this.last;
    const realDt = Math.min(G.maxFrameStep, Math.max(0, interval / 1000));
    this.last = now;
    const start = performance.now();
    this.perf.begin();
    this.tick(realDt);
    this.perf.end(interval, performance.now() - start, this.shownQuality?.id);
    this.input.endFrame();
  }

  /** In this page only: optional slow motion while typing (a match of the server never slows down for one player). */
  typingScale() {
    const typed = this.ctx.typing.active && this.ctx.typing.kind !== 'climb'; // climbing back on is no time to slow down
    return typed && CONFIG.typing.slowMo < 1 && this.sim === this.localSim ? CONFIG.typing.slowMo : 1;
  }

  tick(realDt) {
    const { ctx, sim } = this;
    const p = ctx.player;
    // A match of the server goes on while you look at the pause menu; a local one waits.
    const running = this.ui !== 'paused' || sim !== this.localSim;
    const steering = this.ui === 'playing' && !!p;
    if (running) {
      ctx.typing.update(realDt);
      if (steering && sim.phase === 'countdown') this.playerControl.updateCountdown(realDt);
      else if (steering && STEERING.includes(sim.phase)) this.playerControl.update(realDt);
      else if (p) this.playerControl.idle();
      else this.input.takeMouseDelta();
      sim.step(realDt, this.typingScale());
    }
    if (steering && sim.phase === 'countdown') this.countdownBanner(sim.countdownLeft);

    const speed = p ? p.vel.length() : 0;
    const speed01 = clamp((speed - F.cruiseSpeed) / (F.boostSpeed - F.cruiseSpeed), 0, 1);
    if (running) {
      const pen = sim.penalty;
      if (['playing', 'paused'].includes(this.ui) && p && ACTIVE.includes(sim.phase)) {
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
      const own = this.ui === 'playing' || this.ui === 'paused' ? p : null;
      const quality = this.quality.update(realDt, this.settings.quality);
      this.applyQuality(quality);
      this.world.update(realDt, ctx.camera, {
        dayTime: this.dayTime(realDt),
        shooterTeam: own?.hasComet ? p.team : null,
        focus: own?.pos ?? null,
        detail: quality.cityDetail,
        roam: sim.phase === 'roam',
        ball: ctx.comet.dead ? null : ctx.comet.pos,
      });
      this.effects.update(realDt * sim.timeScale(), flying ? speed : 0, flying ? speed01 : 0);
      // Real shadows cover a square round what the camera looks at.
      ctx.camera.getWorldDirection(shadowCenter);
      shadowCenter.multiplyScalar(G.shadows.radius * G.shadows.ahead).add(ctx.camera.position);
      this.renderer.placeSun(this.world.daylight.lightDir, shadowCenter);
    }
    this.hud.update(realDt, { locked: this.input.locked, playing: flying, power: this.playerControl.power, phase: sim.phase });
    this.nameTags.update(ctx.camera, this.inNetMatch ? this.mirror.tags() : [], this.hud.visible);
    if (this.ui === 'menu') this.menus.tick(realDt);
    this.renderer.render();
  }

  /** The time of day: one sky for everybody in a match of the server, else our own clock in the mode of the settings. */
  dayTime(realDt) {
    if (this.inNetMatch && this.mirror.dayTime !== null) return this.mirror.dayTime;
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

  /**
   * A level of CONFIG.quality: resolution, shadows, bloom, view distance, crowd, particles, sky, name tags (when it or
   * the world changes). A new world has every shader it may need compiled at once (see-through goals too), so none
   * stops a frame later on; another level needs no other shaders (Renderer.warm).
   */
  applyQuality(q) {
    if (q === this.shownQuality && this.world === this.qualityWorld) return;
    const newWorld = this.world !== this.qualityWorld;
    this.shownQuality = q;
    this.qualityWorld = this.world;
    const pixels = q.renderScale * Math.min(window.devicePixelRatio || 1, q.maxPixelRatio);
    this.renderer.setScale(pixels);
    this.renderer.setQuality(pixels >= CONFIG.quality.msaaUntil ? { ...q, msaa: 0 } : q);
    this.world.applyQuality(q, this.renderer.camera);
    this.effects.setLimit(q.particles);
    this.nameTags.reach = q.players;
    if (!newWorld) return;
    this.renderer.warm();
    this.world.goals.whileSeeThrough(() => this.renderer.warm());
  }

  /** 0..1: how much of the wide view a warden gets (full over the water of his crease, fading out beyond it). */
  wardenView(p) {
    if (p.role !== 'warden' || p.mode !== 'fly') return 0;
    const d = this.ctx.pitch.frontDistance(p.pos, p.team);
    const crease = CONFIG.rules.creaseDepth;
    return 1 - smoothstep(crease, crease + CAM.warden.fade, d);
  }

  /**
   * How far from the camera a scooter's cube of `voxels.far.scale` × its size covers `far.pixels` pixels of the picture:
   * beyond it a rider is drawn of such bigger cubes, which look the same there (RiderView).
   */
  farDistance() {
    const VF = CONFIG.voxels.far;
    const cube = CONFIG.voxels.size.scooter * VF.scale * G.riderScale;
    return (this.renderer.canvas.height * cube) / (2 * Math.tan((this.renderer.camera.fov * DEG) / 2) * VF.pixels);
  }

  syncVisuals(dt) {
    const { ctx, effects } = this;
    const sparks = CONFIG.drift.sparkColors;
    const T = CONFIG.feedback.trails;
    const far = this.farDistance() * (this.shownQuality?.riderLod ?? 1);
    for (const r of ctx.riders) {
      this.views.get(r)?.update(r, ctx, ctx.time, dt, r === ctx.player ? Infinity : far);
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
      if ((r.mode === 'down' || r.tumbling || r.anim.spin > 0) && Math.random() < dt * T.dazeRate) effects.daze(r.pos, P.highlight); // dizzy stars
      if (r.mode === 'walk' && r.vel.lengthSq() > 1 && ctx.pitch.inWater(r.pos) && Math.random() < dt * CONFIG.ground.splash) {
        effects.burst(trailPos.set(r.pos.x, ctx.pitch.surfaceAt(r.pos), r.pos.z), [P.shallowsLight, P.paper], CONFIG.feedback.bursts.splash);
      }
    }
    const { comet, beacons, missiles, pitch } = ctx;
    const V = this.ballViews;
    V.comet.update(comet, pitch, ctx.time, dt);
    beacons.forEach((b, i) => V.beacons[i].update(b, ctx.time));
    V.missiles.update(missiles, pitch);
    this.trails.update(ctx, ctx.time);
    this.shotMarker.update(ctx);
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

// The rest of the page, by responsibility (core/game/): the match flow, the connection to the server.
for (const part of [matchPart, netPart]) Object.defineProperties(Game.prototype, Object.getOwnPropertyDescriptors(part));
