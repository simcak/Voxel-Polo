import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { createEvents } from './events.js';
import { Pitch, arenaId, matchTeams, pitchScale } from '../world/Pitch.js';
import { Rider } from '../entities/Rider.js';
import { Comet } from '../entities/Comet.js';
import { Stinger } from '../entities/Stinger.js';
import { Glint } from '../entities/Glint.js';
import { Tricks } from '../control/Tricks.js';
import { AIController } from '../control/AIController.js';
import { bestPassTarget, dropComet, releaseStinger, sealGlint, throwAt, throwComet } from '../control/actions.js';
import { resolveContacts } from '../rules/Contacts.js';
import { resolveCollisions } from '../rules/Collisions.js';
import { Match } from '../rules/Match.js';

const M = CONFIG.match;
const PEN = CONFIG.rules.penalty;
const FOUL = CONFIG.rules.foul;
const AFTER_GLINT = CONFIG.rules.afterGlint;
const STEP = 1 / 60;                          // max physics sub-step
const kickoffSpot = new THREE.Vector3();
const toward = new THREE.Vector3();
const spot = new THREE.Vector3();

/**
 * The game itself: riders, balls, AI, rules and the match flow. No rendering, no DOM,
 * so the very same code runs the single-player match in the browser and the LAN server.
 *
 * Riders are driven by a controller: 'ai' (bots, run here), 'local' (the player in this browser;
 * the page fills its intent before every step) or 'remote' (a LAN player; the server copies the
 * state that player's browser sends and only simulates everything around them).
 *
 * Phases: countdown → play ⇄ goal → ending → over, and play → foul → penalty → play (or goal) after a foul.
 * In an arena with free flight a match is set up in the phase 'roam' first: the people fly over the land around
 * it (see Pitch.open) while the bots wait in the arena; the match itself is a new setup once everyone is there.
 */
export class Simulation {
  /** `ctx` is the shared state object; the page adds its own fields (camera, input …) to the same object. */
  constructor(ctx = {}) {
    this.ctx = ctx;
    ctx.events ??= createEvents();
    ctx.settings ??= {};
    ctx.comet ??= new Comet();
    ctx.stingers ??= Array.from({ length: CONFIG.balls.stinger.count }, (_, i) => new Stinger(i));
    ctx.glint ??= new Glint();
    ctx.riders ??= [];
    ctx.time ??= 0;
    this.tricks = new Tricks(ctx.events);
    this.match = new Match(ctx);
    this.ai = new AIController(ctx);
    this.phase = 'idle';
    this.phaseTime = 0;
    this.timers = [];
    this.demo = false;
    this.active = false;
    this.hold = { rider: null, time: 0 };     // a warden's protected throw-out
    this.penalty = null;                      // { team, shooter, keeper, setup, time, after } while a penalty shot is on
    this.roleChoices = new Map();             // rider → seconds left to pick a new role after sealing the Glint
    this.arrived = new Set();                 // people inside the arena during free flight
    this.bindRules();
  }

  /** Makes this simulation the one that owns `ctx` (the page switches between local and LAN play). */
  activate() {
    const { ctx } = this;
    this.active = true;
    ctx.sim = this;
    ctx.match = this.match;
    ctx.tricks = this.tricks;
  }

  // ── Setup ────────────────────────────────────────────────────────────────

  /**
   * Builds both teams and resets the balls.
   * `teams`: [attacks +X, attacks -X]. `humans`: [{ team, role, index, controller, name, owner }]
   * claims lineup slots for people; every other slot is a bot. `demo`: the fly-around behind the menu.
   * `roam` (an arena with free flight only): 'city' starts the people over the land around the arena, 'arena' where
   * they are in it (after a match); the bots wait on their kickoff spots.
   */
  setup({ teams, pitchSize, arena, humans = [], demo = false, roam = false }) {
    this.activate();
    const { ctx } = this;
    const pair = matchTeams(teams?.[0], teams?.[1]);
    const scale = pitchScale(pitchSize);
    const place = arenaId(arena);
    const p = ctx.pitch;
    if (!p || p.scale !== scale || p.teams.join() !== pair.join() || p.arena !== place) ctx.pitch = new Pitch({ scale, teams: pair, arena: place });
    const { pitch } = ctx;
    this.demo = demo;
    this.timers = [];
    this.hold = { rider: null, time: 0 };
    this.penalty = null;
    this.roleChoices.clear();
    ctx.riders = [];
    ctx.player = null;
    ctx.time = 0;

    for (const team of pitch.teams) {
      let number = 1;
      const lineup = { ...CONFIG.lineup };
      for (const h of humans) if (h.team === team && !lineup[h.role]) lineup[h.role] = 1;
      for (const [role, count] of Object.entries(lineup)) {
        if (!CONFIG.roles[role]) continue;
        for (let index = 0; index < count; index++) {
          const human = humans.find((h) => h.team === team && h.role === role && (h.index ?? 0) === index);
          const roleName = CONFIG.roles[role].name;
          const name = human?.name ?? (count > 1 ? `${roleName} ${index + 1}` : roleName);
          const rider = new Rider({
            id: ctx.riders.length, team, role, index, number: number++, name,
            isPlayer: human?.controller === 'local', controller: human?.controller ?? 'ai', owner: human?.owner ?? null,
            homeSide: pitch.defendSide(team), events: ctx.events,
          });
          rider.placeAt(pitch.formation(team, role, index, count), this.kickoffYaw(team));
          if (rider.isPlayer) ctx.player = rider;
          ctx.riders.push(rider);
        }
      }
    }

    ctx.comet.reset(kickoffSpot.set(0, M.kickoffHeight * pitch.heightScale, 0));
    ctx.stingers.forEach((s, i) => s.reset(new THREE.Vector3(0, 8 + i * 4, i % 2 ? 24 : -24)));
    ctx.glint.reset();
    this.match.reset();
    this.ai.reset();
    this.arrived.clear();
    const roaming = !!roam && !demo && !!pitch.region;
    pitch.setOpen(roaming);
    if (roaming) this.startRoam(roam);
    ctx.events.emit('sim:setup', { riders: ctx.riders });
    this.setPhase(roaming ? 'roam' : demo ? 'play' : 'countdown');
    return ctx.riders;
  }

  // ── Free flight ──────────────────────────────────────────────────────────

  /** The people fly faster over the land (from the city or from where they stand in the arena); the bots wait. */
  startRoam(from) {
    const { ctx } = this;
    const region = ctx.pitch.region;
    let n = 0;
    for (const r of ctx.riders) {
      if (r.controller === 'ai') {
        r.frozen = true;
        continue;
      }
      r.speedFactor = region.cfg.roam.speed;
      if (from === 'city') r.placeAt(region.spawn(n++), region.spawnYaw);
      else this.arrived.add(r); // already inside: the arena counts once they have flown out and back in
    }
  }

  /** Who is inside the arena now; 'roam:arrived' / 'roam:left' when that changes. */
  updateArrivals() {
    const { ctx } = this;
    for (const r of ctx.riders) {
      if (r.controller === 'ai') continue;
      const inside = ctx.pitch.inArena(r.pos);
      if (inside === this.arrived.has(r)) continue;
      if (inside) this.arrived.add(r);
      else this.arrived.delete(r);
      ctx.events.emit(inside ? 'roam:arrived' : 'roam:left', { rider: r });
    }
  }

  /** Free flight, and every person is inside the arena: the match may start. */
  get gathered() {
    const people = this.ctx.riders.filter((r) => r.controller !== 'ai');
    return this.phase === 'roam' && people.length > 0 && people.every((r) => this.arrived.has(r));
  }

  /** Free flight: only the people move (their tricks too); no bots, balls, contacts or clock. */
  roamPhysics(dt) {
    const { ctx } = this;
    const people = ctx.riders.filter((r) => r.controller !== 'ai');
    for (const r of people) if (r.controller !== 'remote') r.steer(dt);
    const steps = Math.max(1, Math.ceil(dt / STEP - 1e-6));
    const h = dt / steps;
    for (let s = 0; s < steps; s++) {
      ctx.time += h;
      for (const r of people) {
        if (r.controller === 'remote') {
          r.remoteTick(h, ctx.pitch);
          continue;
        }
        this.tricks.update(r, h);
        r.update(h, ctx.pitch);
      }
    }
    this.updateArrivals();
  }

  setPhase(phase) {
    if (phase === 'play' && this.phase === 'countdown') this.kickoff();
    this.phase = phase;
    this.phaseTime = 0;
    this.ctx.events.emit('phase', { phase });
  }

  /** Seconds until the whistle while counting down. */
  get countdownLeft() {
    return this.phase === 'countdown' ? Math.max(0, M.countdown - this.phaseTime) : 0;
  }

  /** Shared slow motion after a goal, a foul, a penalty shot on its way and at the end (the same for every player). */
  timeScale() {
    if (this.phase === 'goal') return M.goalSlowMo;
    if (this.phase === 'ending') return M.endSlowMo;
    if (this.phase === 'foul') return FOUL.slowMo;
    if (this.penalty && this.penalty.after !== null) return PEN.shotSlowMo;
    return 1;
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

  // ── Rules ────────────────────────────────────────────────────────────────

  bindRules() {
    const { ctx } = this;
    const on = (type, fn) => ctx.events.on(type, (e) => this.active && fn(e));
    const loseGlint = (rider) => ctx.glint.heldBy === rider && sealGlint(ctx, rider, false);

    on('goal', ({ team }) => {
      for (const r of ctx.riders) if (r.team === team) r.anim.cheer = CONFIG.animation.cheer;
      if (this.penalty) this.endPenalty('goal');
      if (this.phase === 'play') this.setPhase('goal');
      this.after(M.goalCelebration, () => this.restartAfterGoal(ctx.pitch.otherTeam(team)));
    });
    on('match:over', ({ winner }) => {
      for (const r of ctx.riders) if (r.team === winner) r.anim.cheer = M.endCelebration;
      if (this.demo) {
        this.after(4, () => ctx.events.emit('demo:restart', {}));
        return;
      }
      this.setPhase('ending');
      this.after(M.endCelebration, () => this.setPhase('over'));
    });
    for (const type of ['stung', 'knockdown']) on(type, ({ rider }) => loseGlint(rider));
    on('rider:fell', ({ rider }) => {
      loseGlint(rider);
      dropComet(ctx, rider);
    });
    // A foul: the whistle, a moment of slow motion while the fouler flies off to the bench, then the penalty shot.
    on('foul', ({ fouler, victim }) => {
      loseGlint(fouler);
      dropComet(ctx, fouler);
      fouler.sendToBench(ctx.pitch.benchSpot(fouler.team), FOUL.benchTime, FOUL.benchTravel);
      if (this.phase === 'play' && !ctx.comet.dead && this.penaltyShooter(victim.team)) {
        this.setPhase('foul');
        this.after(FOUL.showTime, () => this.phase === 'foul' && this.afterFoul(victim));
        return;
      }
      if (!ctx.comet.dead && victim.mode === 'fly') this.giveComet(victim);
    });
    on('glint:caught', ({ rider }) => this.afterGlint(rider));
  }

  /** The slow motion of a foul is over: the penalty shot, or (nobody can take it) the Comet for the fouled rider. */
  afterFoul(victim) {
    if (this.startPenalty(victim.team)) return;
    this.setPhase('play');
    if (!this.ctx.comet.dead && victim.mode === 'fly') this.giveComet(victim);
  }

  // ── Roles ────────────────────────────────────────────────────────────────

  /** A tracker who sealed the Glint plays on in another role: bots take theirs, a person may still pick for a while. */
  afterGlint(rider) {
    const human = rider.controller !== 'ai';
    this.changeRole(rider, human ? AFTER_GLINT.default : CONFIG.ai.afterGlintRole);
    if (human) this.roleChoices.set(rider, AFTER_GLINT.choiceTime);
  }

  /** A person's pick (the command 'role'), only within the choice time after sealing the Glint. */
  pickRole(rider, role) {
    if (this.roleChoices.has(rider) && AFTER_GLINT.roles.includes(role)) this.changeRole(rider, role);
  }

  /** `rider` plays on as `role`, last in that role's line-up (so kickoff spots stay apart). */
  changeRole(rider, role) {
    if (!CONFIG.roles[role] || rider.role === role) return;
    const index = this.ctx.riders.filter((r) => r.team === rider.team && r.role === role).length;
    rider.setRole(role, index);
    this.ctx.events.emit('rider:role', { rider, role });
  }

  updateRoleChoices(dt) {
    for (const [rider, left] of this.roleChoices) {
      if (left - dt <= 0) this.roleChoices.delete(rider);
      else this.roleChoices.set(rider, left - dt);
    }
  }

  restartAfterGoal(team) {
    const { ctx } = this;
    const catchers = ctx.riders.filter((r) => r.team === team && r.canCatch && r.mode === 'fly');
    const receiver = catchers.find((r) => r.role === 'warden') ?? catchers[0];
    if (receiver) this.giveComet(receiver);
    else ctx.comet.reset(kickoffSpot.set(0, M.kickoffHeight * ctx.pitch.heightScale, 0));
    if (this.phase === 'goal') this.setPhase('play');
  }

  /** Puts the Comet straight into a rider's hands (restart after a goal or a foul). */
  giveComet(rider) {
    const { ctx } = this;
    rider.clearStun();
    ctx.comet.reset(rider.handPosition(new THREE.Vector3()));
    ctx.comet.attach(rider);
    ctx.events.emit('catch', { rider, from: null, kind: 'given' });
  }

  /** Riders face the rival end at kickoff (and while they stand through a penalty shot). */
  kickoffYaw(team) {
    return (this.ctx.pitch.attackSign(team) * Math.PI) / 2;
  }

  // ── Penalty shot ─────────────────────────────────────────────────────────

  /** Who takes a penalty for `team`: a human who can hold the Comet (not the warden), else a bot who can. */
  penaltyShooter(team) {
    const takers = this.ctx.riders.filter((r) => r.team === team && r.canCatch && r.role !== 'warden' && r.mode !== 'bench');
    return takers.find((r) => r.controller !== 'ai') ?? takers.find((r) => r.ready) ?? takers[0] ?? null;
  }

  /**
   * After a foul the fouled team shoots a penalty: their shooter glides to the penalty spot with the Comet,
   * alone against the rival warden; everyone else glides to their kickoff spot and stands still, the Stingers rest.
   * A tracker sealing the Glint may finish his code. Returns false when nobody can take the shot.
   */
  startPenalty(team) {
    const { ctx } = this;
    const { pitch } = ctx;
    const shooter = this.penaltyShooter(team);
    if (!shooter) return false;
    const keeper = ctx.riders.find((r) => r.team !== team && r.role === 'warden' && r.mode !== 'bench') ?? null;
    for (const r of ctx.riders) {
      if (r.mode === 'bench' || r === ctx.glint.heldBy) continue;
      if (r === shooter) {
        pitch.penaltySpot(team, spot);
        r.glideTo(spot, Math.atan2(pitch.attackedGoal(team).x - spot.x, pitch.attackedGoal(team).z - spot.z), PEN.setup);
      } else {
        const count = ctx.riders.filter((x) => x.team === r.team && x.role === r.role).length;
        r.glideTo(pitch.formation(r.team, r.role, r.index, count), this.kickoffYaw(r.team), PEN.setup);
      }
      r.frozen = r !== keeper; // the shooter too, until the setup is over
      r.pinned = r === shooter;
    }
    for (const s of ctx.stingers) {
      if (s.heldBy) releaseStinger(ctx, s.heldBy, s, false);
      s.rest(PEN.setup + PEN.time + PEN.after);
    }
    this.giveComet(shooter);
    this.penalty = { team, shooter, keeper, setup: PEN.setup, time: PEN.time, after: null };
    this.setPhase('penalty');
    ctx.events.emit('penalty:start', { team, shooter, keeper });
    return true;
  }

  /** Setup, then the time to shoot, then a moment for the shot to arrive. A goal ends it through the goal rules. */
  updatePenalty(dt) {
    const pen = this.penalty;
    const { comet } = this.ctx;
    if (pen.setup > 0) {
      pen.setup -= dt;
      if (pen.setup > 0) return;
      pen.shooter.frozen = false; // the shooter may aim and throw (still pinned to the spot)
      this.ctx.events.emit('penalty:go', { team: pen.team, shooter: pen.shooter });
      return;
    }
    if (pen.after === null) {
      if (comet.holder !== pen.shooter) pen.after = PEN.after; // the shot is away
      else if ((pen.time -= dt) <= 0) {
        if (pen.keeper?.mode === 'fly') this.giveComet(pen.keeper);
        this.endPenalty('timeout');
      }
      return;
    }
    if (comet.holder && comet.holder === pen.keeper) this.endPenalty('saved');
    else if (comet.holder || (pen.after -= dt) <= 0) this.endPenalty('missed');
  }

  endPenalty(result) {
    const { ctx } = this;
    const pen = this.penalty;
    this.penalty = null;
    for (const r of ctx.riders) r.frozen = r.pinned = false;
    if (this.phase === 'penalty') this.setPhase('play');
    ctx.events.emit('penalty:end', { team: pen.team, shooter: pen.shooter, keeper: pen.keeper, result });
  }

  /** At the whistle: rocket starts (the page decides them for its own player, bots roll the dice). */
  kickoff() {
    const { ctx } = this;
    const odds = this.ai.level().rocketStart ?? [0, 0, 0];
    for (const r of ctx.riders) {
      if (r.controller === 'remote') continue;
      if (r.controller === 'ai') {
        const roll = Math.random();
        r.launchKickoff(roll < odds[0] ? 'perfect' : roll < odds[0] + odds[1] ? 'good' : roll < odds[0] + odds[1] + odds[2] ? 'stall' : 'none');
      } else {
        r.launchKickoff();
      }
    }
    ctx.comet.vel.set(0, 7, 0); // throw-up at the centre
  }

  /**
   * A warden who gets the Comet has a protected throw-out: nobody can ram, sting or tackle him,
   * but after `roles.warden.holdTime` seconds the Comet goes to the most open teammate by itself.
   */
  updateWardenHold(dt) {
    const { ctx } = this;
    const h = ctx.comet.holder;
    const hold = this.hold;
    if (!h || h.role !== 'warden' || !h.ready) {
      if (hold.rider) hold.rider.protectedTime = 0;
      hold.rider = null;
      return;
    }
    if (hold.rider !== h) {
      hold.rider = h;
      hold.time = CONFIG.roles.warden.holdTime;
      ctx.events.emit('warden:hold', { rider: h });
    }
    hold.time -= dt;
    h.protectedTime = Math.max(0, hold.time);
    if (hold.time > 0) return;
    h.protectedTime = 0;
    hold.rider = null;
    const mate = bestPassTarget(ctx, h);
    if (mate) {
      throwAt(ctx, h, mate.pos, mate.vel, 0.95, 0.9, mate);
    } else {
      const goal = ctx.pitch.attackedGoal(h.team);
      throwComet(ctx, h, toward.subVectors(goal, h.pos).setY(0).normalize().setY(0.25).normalize(), 30);
    }
    ctx.events.emit('warden:autopass', { rider: h });
  }

  // ── Loop ─────────────────────────────────────────────────────────────────

  /**
   * One frame. `realDt` runs timers (celebrations last the same real time for everyone);
   * physics runs on realDt × timeScale() × `extraScale` (single-player typing slow motion).
   */
  step(realDt, extraScale = 1) {
    const { ctx } = this;
    if (this.phase === 'idle' || this.phase === 'over') {
      if (this.phase === 'over') this.physics(realDt * this.timeScale(), false);
      return;
    }
    this.phaseTime += realDt;
    this.runTimers(realDt);
    this.updateRoleChoices(realDt);
    if (this.phase === 'countdown') {
      ctx.time += realDt;
      const left = this.countdownLeft;
      for (const r of ctx.riders) if (r.controller === 'local') r.trackKickoff(r.intent.throttle > 0, left);
      if (left <= 0) this.setPhase('play');
      return;
    }
    this.physics(realDt * this.timeScale() * extraScale, this.phase !== 'ending' && this.phase !== 'foul');
  }

  physics(dt, contacts) {
    const { ctx } = this;
    if (this.phase === 'roam') {
      this.roamPhysics(dt);
      return;
    }
    this.ai.update(dt);
    for (const r of ctx.riders) if (r.controller !== 'remote' && !r.frozen) r.steer(dt);
    const steps = Math.max(1, Math.ceil(dt / STEP - 1e-6));
    const h = dt / steps;
    for (let s = 0; s < steps; s++) {
      ctx.time += h;
      for (const r of ctx.riders) {
        if (r.controller === 'remote') {
          r.remoteTick(h, ctx.pitch);
          continue;
        }
        if (r.frozen) {
          r.updateGlide(h); // lining up for a penalty shot, then standing still
          continue;
        }
        this.tricks.update(r, h);
        r.update(h, ctx.pitch);
      }
      if (contacts) resolveCollisions(ctx);
      ctx.comet.update(h, ctx.pitch);
      for (const st of ctx.stingers) st.update(h, ctx);
      ctx.glint.update(h, ctx, ctx.time);
      if (contacts) {
        resolveContacts(ctx);
        this.updateWardenHold(h);
        if (this.penalty) this.updatePenalty(h);
      }
      this.match.update(h, !this.penalty && this.phase !== 'foul'); // the clock stops for fouls and penalty shots
    }
  }

  /** A human rider (LAN) left: a bot takes over from where they are. */
  releaseRider(rider) {
    rider.controller = 'ai';
    rider.owner = null;
    rider.isPlayer = false;
    rider.shield = false;
    const { role, index } = rider.slot;
    rider.name = CONFIG.roles[role].name + ((CONFIG.lineup[role] ?? 1) > 1 ? ` ${index + 1}` : '');
  }
}
