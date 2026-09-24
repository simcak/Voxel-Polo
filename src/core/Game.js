import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { createEvents } from './events.js';
import { Input } from './Input.js';
import { loadSettings, saveSettings } from './settings.js';
import { clamp } from './math.js';
import { Renderer } from '../render/Renderer.js';
import { CameraRig } from '../render/CameraRig.js';
import { Effects } from '../render/Effects.js';
import { Pitch, TEAM_IDS, otherTeam } from '../world/Pitch.js';
import { World } from '../world/World.js';
import { Rider } from '../entities/Rider.js';
import { Comet } from '../entities/Comet.js';
import { Stinger } from '../entities/Stinger.js';
import { Glint } from '../entities/Glint.js';
import { Tricks } from '../control/Tricks.js';
import { TypingChallenge } from '../control/TypingChallenge.js';
import { PlayerController } from '../control/PlayerController.js';
import { AIController } from '../control/AIController.js';
import { resolveContacts } from '../rules/Contacts.js';
import { Match } from '../rules/Match.js';
import { Hud } from '../ui/Hud.js';
import { Menus } from '../ui/Menus.js';
import { Sfx } from '../audio/Sfx.js';

const M = CONFIG.match;
const F = CONFIG.flight;
const P = CONFIG.palette;
const TX = CONFIG.ui.texts;
const STEP = 1 / 60;                          // max physics sub-step
const LIVE = ['countdown', 'play', 'goal'];   // phases where the player is flying
const trailPos = new THREE.Vector3();

/**
 * Wires every system together and runs the loop.
 * Phases: menu (AI demo behind the menu) → countdown → play ⇄ goal → ending → over.
 * 'paused' freezes any live phase.
 */
export class Game {
  constructor(root) {
    this.settings = loadSettings();
    this.events = createEvents();
    this.renderer = new Renderer(root.querySelector('#stage'), this.settings.pixelSize);
    this.input = new Input(this.renderer.canvas);
    this.pitch = new Pitch();
    this.world = new World(this.renderer.scene, this.pitch);
    this.effects = new Effects(this.renderer.scene, this.renderer.camera);
    this.cameraRig = new CameraRig(this.renderer.camera);
    this.sfx = new Sfx(this.settings.volume);

    // Shared state handed to every system.
    const ctx = (this.ctx = {
      events: this.events,
      input: this.input,
      settings: this.settings,
      pitch: this.pitch,
      camera: this.renderer.camera,
      riders: [],
      player: null,
      comet: new Comet(),
      stingers: Array.from({ length: CONFIG.balls.stinger.count }, (_, i) => new Stinger(i)),
      glint: new Glint(),
      time: 0,
      danger: 0,
    });
    ctx.tricks = new Tricks(this.events);
    ctx.typing = new TypingChallenge(this.input, this.events);
    ctx.match = this.match = new Match(ctx);
    this.ai = new AIController(ctx);
    this.playerControl = new PlayerController(ctx);
    for (const ball of [ctx.comet, ...ctx.stingers, ctx.glint]) this.renderer.scene.add(ball.mesh, ball.shadow);

    this.hud = new Hud(root, ctx, this.playerControl);
    this.menus = new Menus(root, this);
    this.timers = [];
    this.phase = 'menu';
    this.phaseTime = 0;

    this.bindRules();
    this.bindFeedback();
    this.bindInput();
    this.setupMatch(null);
    this.menus.show('menu');
    this.last = performance.now();
    requestAnimationFrame((t) => this.frame(t));
  }

  // ── Match lifecycle ──────────────────────────────────────────────────────

  /** Builds both teams and resets the balls. `choice` = { team, role } for the player, null for the demo. */
  setupMatch(choice) {
    const { ctx } = this;
    const scene = this.renderer.scene;
    ctx.typing.cancel();
    for (const r of ctx.riders) scene.remove(r.mesh, r.shadow);
    ctx.riders = [];
    ctx.player = null;
    this.timers = [];

    for (const team of TEAM_IDS) {
      const lineup = { ...CONFIG.lineup };
      if (choice?.team === team && !lineup[choice.role]) lineup[choice.role] = 1;
      for (const [role, count] of Object.entries(lineup)) {
        if (!CONFIG.roles[role]) continue;
        for (let index = 0; index < count; index++) {
          const isPlayer = !!choice && !ctx.player && team === choice.team && role === choice.role;
          const roleName = CONFIG.roles[role].name;
          const name = isPlayer ? TX.playerName : count > 1 ? `${roleName} ${index + 1}` : roleName;
          const rider = new Rider({ id: ctx.riders.length, team, role, index, isPlayer, name });
          rider.placeAt(this.pitch.formation(team, role, index, count), this.pitch.attackSign(team) > 0 ? Math.PI / 2 : -Math.PI / 2);
          if (isPlayer) ctx.player = rider;
          ctx.riders.push(rider);
          scene.add(rider.mesh, rider.shadow);
        }
      }
    }

    ctx.comet.reset(new THREE.Vector3(0, M.kickoffHeight, 0));
    ctx.stingers.forEach((s, i) => s.reset(new THREE.Vector3(0, 8 + i * 4, i % 2 ? 24 : -24)));
    ctx.glint.reset();
    this.match.reset();
    this.ai.reset();
    this.playerControl.reset();
    this.syncVisuals(0);
    this.hud.setup();
    if (ctx.player) this.cameraRig.snapTo(ctx.player);
  }

  setPhase(phase) {
    this.phase = phase;
    this.phaseTime = 0;
  }

  startMatch() {
    this.sfx.unlock();
    saveSettings(this.settings);
    this.setupMatch({ team: this.settings.team, role: this.settings.role });
    this.menus.hideAll();
    this.hud.show();
    this.hud.kickoff();
    this.input.captureKeys = true;
    this.input.requestLock();
    this.lastCount = null;
    this.setPhase('countdown');
  }

  pause() {
    if (!LIVE.includes(this.phase)) return;
    this.pausedFrom = this.phase;
    this.pausedAt = performance.now();
    this.phase = 'paused';
    this.ctx.typing.cancel();
    this.input.captureKeys = false;
    this.input.releaseAll();
    this.input.exitLock();
    this.menus.showPause();
  }

  resume() {
    if (this.phase !== 'paused') return;
    this.phase = this.pausedFrom;
    this.menus.hideAll();
    this.input.captureKeys = true;
    this.input.requestLock();
  }

  quitToMenu() {
    this.input.exitLock();
    this.input.captureKeys = false;
    this.hud.hide();
    this.setupMatch(null);
    this.setPhase('menu');
    this.menus.show('menu');
  }

  /** End screen; the player's rider is handed to the AI for the background fly-around. */
  finish() {
    this.setPhase('over');
    this.input.exitLock();
    this.input.captureKeys = false;
    this.hud.hide();
    this.menus.showEnd(this.match, this.ctx.player);
    this.ctx.player = null;
  }

  restartAfterGoal(team) {
    const { ctx } = this;
    const catchers = ctx.riders.filter((r) => r.team === team && r.canCatch);
    const receiver = catchers.find((r) => r.role === 'warden') ?? catchers[0];
    if (receiver) {
      receiver.stun = 0;
      ctx.comet.reset(receiver.handPosition(new THREE.Vector3()));
      ctx.comet.attach(receiver);
    } else {
      ctx.comet.reset(new THREE.Vector3(0, M.kickoffHeight, 0));
    }
    if (this.phase === 'goal') this.setPhase('play');
  }

  after(seconds, fn) {
    this.timers.push({ t: seconds, fn });
  }

  runTimers(dt) {
    if (!this.timers.length) return;
    const due = [];
    this.timers = this.timers.filter((timer) => {
      timer.t -= dt;
      if (timer.t > 0) return true;
      due.push(timer.fn);
      return false;
    });
    due.forEach((fn) => fn());
  }

  // ── Event wiring ─────────────────────────────────────────────────────────

  /** Events that change the flow of the match. */
  bindRules() {
    const { ctx, events } = this;
    events.on('goal', ({ team }) => {
      ctx.typing.cancel();
      if (this.phase === 'play') this.setPhase('goal');
      this.after(M.goalCelebration, () => this.restartAfterGoal(otherTeam(team)));
    });
    events.on('match:over', () => {
      ctx.typing.cancel();
      if (this.phase === 'menu') {
        this.after(4, () => this.phase === 'menu' && this.setupMatch(null));
        return;
      }
      this.setPhase('ending');
      this.after(M.endCelebration, () => this.finish());
    });
    const interrupt = (rider) => rider === ctx.player && ctx.typing.cancel();
    events.on('stung', ({ rider }) => interrupt(rider));
    events.on('steal', ({ victim }) => interrupt(victim));
  }

  /** Sound, particles and camera shake. Purely cosmetic reactions to game events. */
  bindFeedback() {
    const { ctx, events, sfx, effects } = this;
    const near = (pos, rider) => this.phase !== 'menu' && (rider === ctx.player || pos.distanceTo(ctx.camera.position) < 55);
    const shake = (rider, amount) => rider === ctx.player && this.cameraRig.addShake(amount);

    events.on('catch', ({ rider, kind }) => {
      effects.burst(ctx.comet.pos, [P.comet, P.cometSeam], { count: 10, speed: 4, life: 0.4, gravity: 0 });
      if (near(rider.pos, rider)) sfx.play(kind === 'pass' ? 'pass' : 'catch');
    });
    events.on('throw', ({ rider }) => near(rider.pos, rider) && sfx.play('throw'));
    events.on('swing', ({ rider, hit }) => rider === ctx.player && !hit && sfx.play('swing'));
    events.on('bat', ({ rider, stinger }) => {
      effects.burst(stinger.pos, [P.paper, P.stingerGlow, P.accent], { count: 14, speed: 9, life: 0.5, gravity: 0 });
      if (near(stinger.pos, rider)) sfx.play('bat');
      shake(rider, 0.3);
    });
    events.on('stung', ({ rider }) => {
      effects.burst(rider.pos, [P.stinger, P.paper, P.inkSoft], { count: 20, speed: 8, life: 0.6, gravity: -3 });
      if (near(rider.pos, rider)) sfx.play('stung');
      shake(rider, 1);
    });
    events.on('steal', ({ rider, victim }) => {
      if (near(rider.pos, rider) || victim === ctx.player) sfx.play('steal');
      shake(victim, 0.5);
    });
    events.on('trick:start', ({ rider }) => effects.burst(rider.pos, P.paper, { count: 6, speed: 3, life: 0.4, gravity: 0 }));
    events.on('trick', ({ rider, combo }) => rider === ctx.player && sfx.play(combo > 1 ? 'combo' : 'trick'));
    events.on('grab', ({ rider, caught }) => rider === ctx.player && !caught && sfx.play('grabMiss'));
    events.on('typing:key', ({ correct }) => sfx.play(correct ? 'key' : 'keyError'));
    events.on('typing:end', ({ quality, timedOut }) => sfx.play(!timedOut && quality >= 0.7 ? 'typeGood' : 'typeBad'));
    events.on('goal', ({ team, hoop }) => {
      const T = CONFIG.teams[team];
      effects.burst(hoop, [T.color, T.light, P.paper, P.accent], { count: 120, speed: 16, life: 1.8, gravity: -7 });
      this.world.celebrate(team, M.goalCelebration + 1);
      if (this.phase !== 'menu') sfx.play('goal');
    });
    events.on('glint:spawn', () => this.phase !== 'menu' && sfx.play('glint'));
    const puff = ({ pos }) => effects.burst(pos, [P.glint, P.paper], { count: 24, speed: 6, life: 0.7, gravity: 0 });
    events.on('glint:vanish', puff);
    events.on('glint:appear', (e) => {
      puff(e);
      if (ctx.player?.role === 'tracker') sfx.play('glint');
    });
    events.on('match:over', ({ catcher }) => {
      effects.burst(catcher.pos, [P.glint, P.paper, P.accent], { count: 90, speed: 12, life: 1.6, gravity: -4 });
      this.world.celebrate(catcher.team, 6);
      if (this.phase !== 'menu') sfx.play('victory');
    });
  }

  bindInput() {
    const { input } = this;
    input.onLockChange = (locked) => {
      if (!locked && LIVE.includes(this.phase)) this.pause();
    };
    input.onKey = (code) => {
      if (!CONFIG.controls.keys.pause.includes(code)) return;
      if (this.phase !== 'paused') this.pause();
      else if (performance.now() - this.pausedAt > 400) this.resume(); // the same Esc that unlocked the mouse must not resume
    };
    this.renderer.canvas.addEventListener('mousedown', () => {
      if (LIVE.includes(this.phase) && !input.locked) input.requestLock();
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

  timeScale() {
    if (this.ctx.typing.active) return CONFIG.typing.slowMo;
    if (this.phase === 'goal') return M.goalSlowMo;
    if (this.phase === 'ending') return M.endSlowMo;
    return 1;
  }

  tick(realDt) {
    const { ctx } = this;
    const running = this.phase !== 'paused';
    if (running) {
      this.phaseTime += realDt;
      this.runTimers(realDt);
      ctx.typing.update(realDt);
    }
    const dt = realDt * this.timeScale();
    const p = ctx.player;
    const speed = p ? p.vel.length() : 0;
    const speed01 = clamp((speed - F.cruiseSpeed) / (F.boostSpeed - F.cruiseSpeed), 0, 1);

    switch (this.phase) {
      case 'menu':
      case 'over':
        this.simulate(dt, realDt);
        this.cameraRig.orbit(realDt);
        break;
      case 'countdown':
        this.countdown(realDt);
        break;
      case 'play':
      case 'goal':
      case 'ending':
        this.simulate(dt, realDt);
        this.cameraRig.follow(p, realDt, speed01);
        break;
      default:
        break; // paused: keep showing the last frame
    }

    const flying = LIVE.includes(this.phase) && !!p;
    ctx.danger = flying ? this.stingerDanger(p) : 0;
    this.sfx.ambience(flying ? speed / F.boostSpeed : 0, ctx.danger);
    if (running) {
      this.world.update(realDt, ctx.camera);
      this.effects.update(dt, flying ? speed : 0, flying ? speed01 : 0);
    }
    this.hud.update(realDt, { locked: this.input.locked, playing: flying });
    this.renderer.render();
  }

  countdown(realDt) {
    const { ctx } = this;
    const left = M.countdown - this.phaseTime;
    const shown = Math.ceil(left);
    if (shown > 0 && shown !== this.lastCount) {
      this.lastCount = shown;
      this.hud.banner(String(shown), 'count');
      this.sfx.play('countdown');
    }
    this.input.takeMouseDelta();
    ctx.time += realDt;
    this.syncVisuals(realDt);
    this.cameraRig.follow(ctx.player, realDt, 0);
    if (left <= 0) {
      this.setPhase('play');
      this.hud.banner(TX.go, 'go');
      this.sfx.play('whistle');
      ctx.comet.vel.set(0, 7, 0); // throw-up at the centre
    }
  }

  simulate(dt, realDt) {
    const { ctx } = this;
    const player = ctx.player;
    if (player && (this.phase === 'play' || this.phase === 'goal')) {
      this.playerControl.update(realDt);
    } else if (player) {
      const i = player.intent;
      i.yaw = i.pitch = i.throttle = i.strafe = i.lift = 0;
      i.boost = false;
      this.input.takeMouseDelta();
    }
    this.ai.update(dt);
    for (const r of ctx.riders) r.steer(dt);

    const steps = Math.max(1, Math.ceil(dt / STEP - 1e-6));
    const h = dt / steps;
    const contacts = this.phase !== 'ending' && this.phase !== 'over';
    for (let s = 0; s < steps; s++) {
      ctx.time += h;
      for (const r of ctx.riders) {
        ctx.tricks.update(r, h);
        r.update(h, this.pitch);
      }
      ctx.comet.update(h, this.pitch);
      for (const st of ctx.stingers) st.update(h, ctx);
      ctx.glint.update(h, ctx, ctx.time);
      if (contacts) resolveContacts(ctx);
      this.match.update(h);
    }
    this.syncVisuals(dt);
  }

  syncVisuals(dt) {
    const { ctx, effects } = this;
    for (const r of ctx.riders) {
      r.syncMesh(ctx.time, dt);
      if (r.boosting && r !== ctx.player && Math.random() < 0.6) {
        effects.trail(trailPos.copy(r.pos).addScaledVector(r.forward, -1.8), CONFIG.teams[r.team].light, 0.4);
      }
    }
    const { comet, glint, stingers } = ctx;
    comet.sync();
    glint.sync();
    for (const s of stingers) {
      s.sync();
      if (s.launched) effects.trail(s.pos, P.stingerGlow, 0.3);
    }
    if (!comet.holder && comet.vel.lengthSq() > 100) effects.trail(comet.pos, P.comet, 0.35);
    if (glint.visible && Math.random() < 0.5) effects.trail(glint.pos, P.glint, 0.6);
  }

  /** 0..1: how close a Stinger that is after the player has come. */
  stingerDanger(player) {
    let danger = 0;
    for (const s of this.ctx.stingers) {
      const hunting = s.target === player || (s.launched && s.launchTeam !== player.team);
      if (hunting) danger = Math.max(danger, clamp(1 - s.pos.distanceTo(player.pos) / 30, 0, 1));
    }
    return danger;
  }
}
