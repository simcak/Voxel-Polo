import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { createEvents } from './events.js';
import { Input } from './Input.js';
import { loadSettings, saveSettings } from './settings.js';
import { clamp } from './math.js';
import { Renderer } from '../render/Renderer.js';
import { CameraRig } from '../render/CameraRig.js';
import { Effects } from '../render/Effects.js';
import { RiderView } from '../render/RiderView.js';
import { Pitch, TEAM_IDS, otherTeam, pitchScale } from '../world/Pitch.js';
import { World } from '../world/World.js';
import { Rider } from '../entities/Rider.js';
import { Comet } from '../entities/Comet.js';
import { Stinger } from '../entities/Stinger.js';
import { Glint } from '../entities/Glint.js';
import { Tricks } from '../control/Tricks.js';
import { TypingChallenge } from '../control/TypingChallenge.js';
import { PlayerController } from '../control/PlayerController.js';
import { AIController } from '../control/AIController.js';
import { dropComet, sealGlint } from '../control/actions.js';
import { resolveContacts } from '../rules/Contacts.js';
import { resolveCollisions } from '../rules/Collisions.js';
import { Match } from '../rules/Match.js';
import { Hud } from '../ui/Hud.js';
import { Menus } from '../ui/Menus.js';
import { Sfx } from '../audio/Sfx.js';

const M = CONFIG.match;
const F = CONFIG.flight;
const G = CONFIG.graphics;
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
    this.pitch = new Pitch(pitchScale(this.settings.pitchSize));
    this.world = new World(this.renderer.scene, this.pitch);
    this.effects = new Effects(this.renderer.scene, this.renderer.camera);
    this.cameraRig = new CameraRig(this.renderer.camera);
    this.sfx = new Sfx(this.settings.volume);
    this.views = new Map();
    this.applyPitchScale();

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
    this.playerControl = new PlayerController(ctx, this.cameraRig);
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

  /** Rebuilds the pitch and scenery when the chosen size differs from the current one. */
  ensurePitchSize() {
    const scale = pitchScale(this.settings.pitchSize);
    if (scale === this.pitch.scale) return;
    this.world.dispose();
    this.pitch = new Pitch(scale);
    this.ctx.pitch = this.pitch;
    this.world = new World(this.renderer.scene, this.pitch);
    this.applyPitchScale();
  }

  applyPitchScale() {
    const s = this.pitch.scale;
    this.cameraRig.orbitScale = s;
    this.renderer.scene.fog.far = G.fogFar * (1 + (s - 1) * 0.5);
  }

  /** Builds both teams and resets the balls. `choice` = { team, role } for the player, null for the demo. */
  setupMatch(choice) {
    const { ctx } = this;
    const scene = this.renderer.scene;
    this.playerControl.interrupt();
    this.ensurePitchSize();
    for (const view of this.views.values()) scene.remove(...view.objects);
    this.views.clear();
    ctx.riders = [];
    ctx.player = null;
    this.timers = [];

    for (const team of TEAM_IDS) {
      const lineup = { ...CONFIG.lineup };
      if (choice?.team === team && !lineup[choice.role]) lineup[choice.role] = 1;
      let number = 1;
      for (const [role, count] of Object.entries(lineup)) {
        if (!CONFIG.roles[role]) continue;
        for (let index = 0; index < count; index++) {
          const isPlayer = !!choice && !ctx.player && team === choice.team && role === choice.role;
          const roleName = CONFIG.roles[role].name;
          const name = isPlayer ? TX.playerName : count > 1 ? `${roleName} ${index + 1}` : roleName;
          const rider = new Rider({
            id: ctx.riders.length, team, role, index, number: number++, isPlayer, name,
            homeSide: this.pitch.defendSide(team), events: this.events,
          });
          rider.placeAt(this.pitch.formation(team, role, index, count), this.pitch.attackSign(team) > 0 ? Math.PI / 2 : -Math.PI / 2);
          if (isPlayer) ctx.player = rider;
          ctx.riders.push(rider);
          const view = new RiderView(rider);
          this.views.set(rider, view);
          scene.add(...view.objects);
        }
      }
    }

    ctx.comet.reset(new THREE.Vector3(0, M.kickoffHeight * this.pitch.heightScale, 0));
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
    document.activeElement?.blur?.(); // Space must climb, not press the focused menu button again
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
    this.playerControl.interrupt();
    this.input.captureKeys = false;
    this.input.releaseAll();
    this.input.exitLock();
    this.menus.showPause();
  }

  resume() {
    if (this.phase !== 'paused') return;
    this.phase = this.pausedFrom;
    this.menus.hideAll();
    document.activeElement?.blur?.();
    this.input.captureKeys = true;
    this.input.requestLock();
    if (this.ctx.player && this.ctx.glint.heldBy === this.ctx.player) this.playerControl.startCode(); // a fresh line after a pause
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
    const catchers = ctx.riders.filter((r) => r.team === team && r.canCatch && r.mode === 'fly');
    const receiver = catchers.find((r) => r.role === 'warden') ?? catchers[0];
    if (receiver) giveComet(ctx, receiver);
    else ctx.comet.reset(new THREE.Vector3(0, M.kickoffHeight * this.pitch.heightScale, 0));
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
    const interrupt = (rider) => rider === ctx.player && this.playerControl.interrupt();
    const loseGlint = (rider) => ctx.glint.heldBy === rider && sealGlint(ctx, rider, false);

    events.on('goal', ({ team }) => {
      this.playerControl.interrupt();
      for (const r of ctx.riders) if (r.team === team) r.anim.cheer = CONFIG.animation.cheer;
      if (this.phase === 'play') this.setPhase('goal');
      this.after(M.goalCelebration, () => this.restartAfterGoal(otherTeam(team)));
    });
    events.on('match:over', ({ catcher, winner }) => {
      this.playerControl.interrupt();
      for (const r of ctx.riders) if (r.team === (catcher?.team ?? winner)) r.anim.cheer = M.endCelebration;
      if (this.phase === 'menu') {
        this.after(4, () => this.phase === 'menu' && this.setupMatch(null));
        return;
      }
      this.setPhase('ending');
      this.after(M.endCelebration, () => this.finish());
    });
    for (const type of ['stung', 'knockdown']) {
      events.on(type, ({ rider }) => {
        interrupt(rider);
        loseGlint(rider);
      });
    }
    events.on('steal', ({ victim }) => interrupt(victim));
    events.on('knock', ({ victim }) => interrupt(victim));
    events.on('rider:fell', ({ rider }) => {
      interrupt(rider);
      loseGlint(rider);
      dropComet(ctx, rider);
    });
    events.on('foul', ({ fouler, victim }) => {
      interrupt(fouler);
      loseGlint(fouler);
      dropComet(ctx, fouler);
      fouler.sendToBench(this.pitch.benchSpot(fouler.team), CONFIG.rules.foul.benchTime);
      if (fouler === ctx.player) this.cameraRig.snapTo(fouler);
      if (!ctx.comet.dead && victim.mode === 'fly') giveComet(ctx, victim);
    });
    events.on('goal:denied', ({ team, hoop }) => this.world.flashHoop(team, hoop.index));
  }

  /** Sound, particles and camera shake. Purely cosmetic reactions to game events. */
  bindFeedback() {
    const { ctx, events, sfx, effects } = this;
    const near = (pos, rider) => this.phase !== 'menu' && (rider === ctx.player || pos.distanceTo(ctx.camera.position) < 55);
    const shake = (rider, amount) => rider === ctx.player && this.cameraRig.addShake(amount);
    const mine = (rider) => rider === ctx.player;

    events.on('catch', ({ rider, kind }) => {
      effects.burst(ctx.comet.pos, [P.comet, P.cometSeam], { count: 10, speed: 4, life: 0.4, gravity: 0 });
      if (near(rider.pos, rider)) sfx.play(kind === 'pass' ? 'pass' : 'catch');
    });
    events.on('throw', ({ rider }) => near(rider.pos, rider) && sfx.play('throw'));
    events.on('swing', ({ rider, hit }) => mine(rider) && !hit && sfx.play('swing'));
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
      effects.burst(rider.pos, [P.grassDark, P.sand, P.paper], { count: 26, speed: 6, life: 0.7, gravity: -8 });
      if (near(rider.pos, rider)) sfx.play('crash');
      shake(rider, 1.2);
    });
    events.on('rider:mounted', ({ rider }) => mine(rider) && sfx.play('go'));
    events.on('foul', ({ fouler, victim }) => {
      if (this.phase !== 'menu') sfx.play('whistle');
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
    events.on('glint:grab', ({ rider }) => {
      puff({ pos: ctx.glint.pos });
      if (near(rider.pos, rider)) sfx.play('glint');
    });
    events.on('glint:escaped', ({ rider }) => {
      puff({ pos: ctx.glint.pos });
      if (near(rider.pos, rider)) sfx.play('codeFail');
    });
    events.on('match:over', ({ catcher, winner }) => {
      if (catcher) effects.burst(catcher.pos, [P.glint, P.paper, P.accent], { count: 90, speed: 12, life: 1.6, gravity: -4 });
      if (catcher || winner) this.world.celebrate(catcher?.team ?? winner, 6);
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
    // Any click during a match (re)locks the mouse; the HUD never blocks it.
    window.addEventListener('mousedown', () => {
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
    if (this.ctx.typing.active && CONFIG.typing.slowMo < 1) return CONFIG.typing.slowMo;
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
      this.updateHoopTints();
      this.world.update(realDt, ctx.camera);
      this.effects.update(dt, flying ? speed : 0, flying ? speed01 : 0);
    }
    this.hud.update(realDt, { locked: this.input.locked, playing: flying, power: this.playerControl.power });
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
      i.boost = i.reverse = false;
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
      if (contacts) resolveCollisions(ctx);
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
    const sparks = CONFIG.drift.sparkColors;
    for (const r of ctx.riders) {
      this.views.get(r)?.update(r, ctx, ctx.time, dt);
      const tail = () => trailPos.copy(r.pos).addScaledVector(r.forward, -1.8);
      if (r.drift.active) {
        if (r.drift.stage > 0) Math.random() < 0.6 && effects.spark(tail(), r.vel, sparks[r.drift.stage - 1]);
        else if (Math.random() < 0.35) effects.spark(tail(), r.vel, P.paper, 0.18); // dust before the first spark stage
      } else if ((r.boosting || r.turbo.time > 0) && r !== ctx.player && Math.random() < 0.6) {
        effects.trail(tail(), CONFIG.teams[r.team].light, 0.4);
      }
      if (r.mode === 'down' && Math.random() < dt * 10) effects.daze(r.pos, P.glint); // dizzy stars over a fallen rider
    }
    const { comet, glint, stingers } = ctx;
    comet.sync();
    glint.sync();
    for (const s of stingers) {
      s.sync();
      if (s.launched) effects.trail(s.pos, P.stingerGlow, 0.3, true);
    }
    if (!comet.holder && comet.vel.lengthSq() > 100) effects.trail(comet.pos, P.comet, 0.35, true);
    if (glint.visible && Math.random() < 0.5) effects.trail(glint.pos, P.glint, 0.6);
  }

  /** Your rival hoops glow red while you carry the Comet from too far away to score. */
  updateHoopTints() {
    const { ctx } = this;
    const p = ctx.player;
    for (const team of TEAM_IDS) {
      const blocked = !!p && p.hasComet && p.team !== team && !this.pitch.inShootingZone(p.pos, p.team);
      this.world.setHoopTint(team, blocked ? 0.85 : 0);
    }
  }

  /** 0..1: how close a Stinger that is after the player has come. */
  stingerDanger(player) {
    let danger = 0;
    for (const s of this.ctx.stingers) {
      const hunting = s.target === player || (s.launched && s.launchTeam !== player.team);
      if (hunting) danger = Math.max(danger, clamp(1 - s.pos.distanceTo(player.pos) / 30, 0, 1));
    }
    return player.shield ? danger * 0.3 : danger;
  }
}

/** Puts the Comet straight into a rider's hands (restart after a goal or a foul). */
function giveComet(ctx, rider) {
  rider.stun = 0;
  ctx.comet.reset(rider.handPosition(new THREE.Vector3()));
  ctx.comet.attach(rider);
}
