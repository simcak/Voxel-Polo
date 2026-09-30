import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { clamp, lerp, wrapAngle } from '../core/math.js';
import { Rider } from '../entities/Rider.js';
import { holdPoint } from '../entities/Stinger.js';
import { Pitch, arenaId, pitchScale } from '../world/Pitch.js';
import { Tricks, trickRotation } from '../control/Tricks.js';
import { NET, packRider, unpackEvent, unpackRider } from './protocol.js';

const M = CONFIG.match;
const FOUL = CONFIG.rules.foul;
const PEN = CONFIG.rules.penalty;
const TRICKS = CONFIG.tricks.list;
const STEP = 1 / 60;
const LOCAL_STATS = ['tricks', 'falls', 'typed', 'typedQuality']; // counted in this page, the rest on the server
const v3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);
const hand = new THREE.Vector3();

/** Score and clock of a LAN match, as the server reports them (same fields the HUD reads from Match). */
class MatchMirror {
  constructor() {
    this.reset([]);
  }

  reset(teams) {
    this.teams = [...teams];
    this.score = Object.fromEntries(this.teams.map((t) => [t, 0]));
    this.clock = 0;
    this.over = false;
    this.winner = null;
    this.reason = null;
  }
}

/**
 * A LAN match seen from one page. The server runs the real Simulation; this mirror flies the
 * player's own rider right here (no lag on your own controls), shows everyone else a moment in
 * the past so they move smoothly, predicts the balls and replays the server's events for sound,
 * particles and the HUD. It offers the same surface the page uses on a Simulation.
 */
export class Mirror {
  constructor(ctx) {
    this.ctx = ctx;
    this.match = new MatchMirror();
    this.tricks = new Tricks(ctx.events);
    this.phase = 'idle';
    this.phaseTime = 0;
    this.active = false;
    this.snaps = [];          // { at, riders: Map(id → unpacked) } recent snapshots for interpolation
    this.latest = null;       // the newest snapshot as received
    this.latestAt = 0;
    this.clock = 0;           // local seconds since the match was joined
    this.sendTimer = 0;
    this.send = null;         // (packedRider) → sends the own rider to the server
    this.penalty = null;      // a penalty shot as the server runs it: { team, shooter, keeper, setup, time, shot }
    this.arrived = new Set(); // free flight: ids of the people inside the arena
  }

  activate() {
    const { ctx } = this;
    this.active = true;
    ctx.sim = this;
    ctx.match = this.match;
    ctx.tricks = this.tricks;
  }

  /** Builds the same line-up as the server (ids, numbers and order come from it). */
  setup(setup, you, send) {
    this.activate();
    const { ctx } = this;
    this.send = send;
    const scale = pitchScale(setup.pitchSize);
    const arena = arenaId(setup.arena);
    const p = ctx.pitch;
    if (!p || p.scale !== scale || p.teams.join() !== setup.teams.join() || p.arena !== arena) ctx.pitch = new Pitch({ scale, teams: setup.teams, arena });
    const { pitch } = ctx;
    ctx.riders = setup.riders.map((d) => {
      const mine = d.owner === you;
      const count = CONFIG.lineup[d.role] ?? 1;
      const r = new Rider({
        id: d.id, team: d.team, role: d.slot.role, index: d.slot.index, number: d.number, name: mine ? CONFIG.ui.texts.playerName : d.name,
        isPlayer: mine, controller: mine ? 'local' : 'net', owner: d.owner, homeSide: pitch.defendSide(d.team), events: ctx.events,
      });
      r.setRole(d.role, d.index); // a tracker may already play on in another role
      if (d.at) r.placeAt(new THREE.Vector3(d.at[0], d.at[1], d.at[2]), d.at[3]);
      else r.placeAt(pitch.formation(d.team, d.role, d.index, count), pitch.attackSign(d.team) > 0 ? Math.PI / 2 : -Math.PI / 2);
      return r;
    });
    ctx.player = ctx.riders.find((r) => r.isPlayer) ?? null;
    ctx.comet.reset(new THREE.Vector3(0, M.kickoffHeight * pitch.heightScale, 0));
    ctx.stingers.forEach((s) => s.reset(new THREE.Vector3(0, 10, 0)));
    ctx.glint.reset();
    ctx.time = 0;
    this.match.reset(pitch.teams);
    this.snaps = [];
    this.latest = null;
    this.clock = 0;
    this.penalty = null;
    this.arrived.clear();
    this.phase = setup.phase ?? 'countdown';
    this.phaseTime = 0;
    pitch.setOpen(this.phase === 'roam');
    if (this.phase === 'roam' && ctx.player) ctx.player.speedFactor = pitch.region.cfg.roam.speed;
    ctx.events.emit('sim:setup', { riders: ctx.riders });
  }

  /** Free flight, and every person is inside the arena (as the server last said). */
  get gathered() {
    const people = this.ctx.riders.filter((r) => r.owner !== null && r.owner !== undefined);
    return this.phase === 'roam' && people.length > 0 && people.every((r) => this.arrived.has(r.id));
  }

  /** A player now controlled by someone else (or a bot) keeps showing up through snapshots. */
  byId(id) {
    return id === null || id === undefined || id < 0 ? null : this.ctx.riders.find((r) => r.id === id) ?? null;
  }

  get countdownLeft() {
    return this.phase === 'countdown' ? Math.max(0, M.countdown - this.phaseTime) : 0;
  }

  timeScale() {
    if (this.phase === 'goal') return M.goalSlowMo;
    if (this.phase === 'ending') return M.endSlowMo;
    if (this.phase === 'foul') return FOUL.slowMo;
    if (this.penalty?.shot) return PEN.shotSlowMo;
    return 1;
  }

  // ── Snapshots ────────────────────────────────────────────────────────────

  applySnapshot(s) {
    const { ctx } = this;
    const riders = new Map(s.r.map((a) => [a[0], unpackRider(a)]));
    for (const r of ctx.riders) {
      const role = riders.get(r.id)?.role;
      if (role && role !== r.role) this.changeRole(r, role);
    }
    this.snaps.push({ at: this.clock, riders });
    while (this.snaps.length > 12) this.snaps.shift();
    this.latest = s;
    this.latestAt = this.clock;

    // Match state
    const m = this.match;
    ctx.pitch.teams.forEach((t, i) => (m.score[t] = s.sc[i] ?? 0));
    m.clock = s.cl;
    m.over = !!s.ov;
    m.winner = s.ov?.winner ?? null;
    m.reason = s.ov?.reason ?? null;
    this.phaseTime = s.pt;
    if (s.ph !== this.phase) this.setPhase(s.ph);
    this.arrived = new Set(s.ar ?? []);

    // Who holds what (the page needs these at once, for hints and the throw buttons)
    const holder = this.byId(s.c[6]);
    for (const r of ctx.riders) r.hasComet = r === holder;
    ctx.comet.holder = holder;
    ctx.comet.dead = !!s.c[7];
    const p = ctx.player;
    if (p && s.you) p.protectedTime = s.you.protectedTime;
    if (p && s.stats) for (const [k, v] of Object.entries(s.stats)) if (!LOCAL_STATS.includes(k)) p.stats[k] = v;
    this.applyBalls(s);
    this.applyPenalty(s.pen);

    // What happened to my rider on the server (knocks, stuns, the bench), then the events.
    if (p && s.fx) for (const fx of s.fx) p.applyEffect(fx);
    for (const e of s.ev ?? []) {
      const [type, payload] = unpackEvent(e, ctx, v3);
      ctx.events.emit(type, payload);
    }
  }

  /** The server moved a rider to another role (a tracker after sealing the Glint): the same here. */
  changeRole(rider, role) {
    rider.setRole(role, this.ctx.riders.filter((r) => r.team === rider.team && r.role === role).length);
    this.ctx.events.emit('rider:role', { rider, role });
  }

  setPhase(phase) {
    const was = this.phase;
    this.phase = phase;
    this.ctx.pitch.setOpen(phase === 'roam');
    if (was === 'countdown' && phase === 'play') this.ctx.player?.launchKickoff();
    this.ctx.events.emit('phase', { phase });
  }

  applyBalls(s) {
    const { ctx } = this;
    const { stingers, glint } = ctx;
    s.s.forEach((a, i) => {
      const st = stingers[i];
      if (!st) return;
      st.launchTimer = a[6] >= 0 ? 1 : 0;
      st.launchTeam = a[6] >= 0 ? ctx.pitch.teams[a[6]] : null;
      st.heldBy = this.byId(a[7]);
      st.homingTarget = this.byId(a[8]);
      st.target = this.byId(a[9]);
    });
    glint.active = !!s.g[6];
    glint.visible = !!s.g[7];
    glint.heldBy = this.byId(s.g[8]);
    glint.fatigue = s.g[9];
  }

  /** A penalty shot: my rider stands still, or takes the shot pinned to the spot, or keeps goal. */
  applyPenalty(pen) {
    const { ctx } = this;
    const shooter = pen ? this.byId(pen[0]) : null;
    this.penalty = shooter ? { team: shooter.team, shooter, keeper: this.byId(pen[1]), setup: pen[2], time: pen[3], shot: !!pen[4] } : null;
    const p = ctx.player;
    if (!p) return;
    const P = this.penalty;
    const standing = !!P && p !== P.keeper && p.mode !== 'bench' && ctx.glint.heldBy !== p;
    p.pinned = !!P && p === P.shooter;
    p.frozen = standing && !(p.pinned && P.setup <= 0);
  }

  // ── Frame ────────────────────────────────────────────────────────────────

  step(realDt) {
    const { ctx } = this;
    const p = ctx.player;
    this.clock += realDt;
    this.phaseTime += realDt;
    const dt = realDt * this.timeScale();
    ctx.time += dt;

    if (p && this.phase === 'countdown') {
      p.trackKickoff(p.intent.throttle > 0, this.countdownLeft);
    } else if (p?.frozen) {
      p.updateGlide(dt); // lining up for a penalty shot, then standing still
    } else if (p && this.phase !== 'idle' && this.phase !== 'over') {
      // My own rider: the same physics as in single-player, right here.
      p.steer(dt);
      const steps = Math.max(1, Math.ceil(dt / STEP - 1e-6));
      for (let k = 0; k < steps; k++) {
        this.tricks.update(p, dt / steps);
        p.update(dt / steps, ctx.pitch);
      }
    }
    this.interpolateRiders();
    this.placeBalls();

    this.sendTimer -= realDt;
    if (p && this.send && this.sendTimer <= 0 && this.phase !== 'over') {
      this.sendTimer = 1 / NET.stateRate;
      this.send(packRider(p));
    }
  }

  /** Everyone but me, shown `interpDelay` seconds in the past between two snapshots. */
  interpolateRiders() {
    const { ctx } = this;
    if (!this.snaps.length) return;
    const t = this.clock - NET.interpDelay;
    let a = this.snaps[0];
    let b = this.snaps[this.snaps.length - 1];
    for (let i = 0; i < this.snaps.length - 1; i++) {
      if (this.snaps[i].at <= t && this.snaps[i + 1].at >= t) {
        a = this.snaps[i];
        b = this.snaps[i + 1];
        break;
      }
    }
    const k = b.at > a.at ? clamp((t - a.at) / (b.at - a.at), 0, 1) : 1;
    for (const r of ctx.riders) {
      if (r === ctx.player && r.controller === 'local') continue;
      const ob = b.riders.get(r.id);
      if (!ob) continue;
      const oa = a.riders.get(r.id) ?? ob;
      r.pos.set(lerp(oa.pos[0], ob.pos[0], k), lerp(oa.pos[1], ob.pos[1], k), lerp(oa.pos[2], ob.pos[2], k));
      r.vel.set(...ob.vel);
      r.yaw = oa.yaw + wrapAngle(ob.yaw - oa.yaw) * k;
      r.pitch = wrapAngle(oa.pitch + wrapAngle(ob.pitch - oa.pitch) * k);
      r.speed = ob.speed;
      r.turnRate = ob.turnRate;
      r.mode = ob.mode;
      r.modeTime = ob.modeTime;
      Object.assign(r, { boosting: ob.boosting, shield: ob.shield, atHalfLine: ob.atHalfLine });
      Object.assign(r, { stun: ob.stun, recover: ob.recover, protectedTime: ob.protectedTime, charge01: ob.charge01 });
      Object.assign(r, { catchTime: ob.catchTime, shoveTime: ob.shoveTime, reachTime: ob.reachTime, invuln: ob.invuln, boost: ob.boost });
      Object.assign(r.anim, ob.anim);
      Object.assign(r.drift, ob.drift);
      r.turbo.time = ob.turbo;
      r.broomPos.set(...ob.broomPos);
      r.broomYaw = ob.broomYaw;
      const def = ob.trick && TRICKS[ob.trick];
      if (def) trickRotation(r.trickRotation, def, clamp(ob.trickT / def.duration, 0, 1));
      else r.trickRotation.set(0, 0, 0);
      r.orient();
    }
  }

  /** Balls: in a hand, or where the last snapshot says plus a short prediction. */
  placeBalls() {
    const { ctx } = this;
    const s = this.latest;
    if (!s) return;
    const age = Math.min(this.clock - this.latestAt, NET.maxExtrapolate);
    const { comet, stingers, glint } = ctx;
    if (comet.holder) {
      comet.holder.handPosition(comet.pos);
      comet.vel.copy(comet.holder.vel);
    } else {
      comet.vel.set(s.c[3], s.c[4], s.c[5]);
      comet.pos.set(s.c[0], s.c[1], s.c[2]).addScaledVector(comet.vel, age);
      comet.pos.y = Math.max(comet.radius, comet.pos.y - 0.5 * CONFIG.balls.comet.gravity * age * age);
    }
    s.s.forEach((a, i) => {
      const st = stingers[i];
      if (!st) return;
      const holder = st.heldBy;
      if (holder && holder === ctx.player) {
        holdPoint(holder, st.pos);
        st.vel.copy(holder.vel);
        return;
      }
      st.vel.set(a[3], a[4], a[5]);
      st.pos.set(a[0], a[1], a[2]).addScaledVector(st.vel, age);
    });
    if (glint.heldBy) {
      glint.heldBy.handPosition(hand);
      glint.pos.copy(hand);
    } else {
      glint.vel.set(s.g[3], s.g[4], s.g[5]);
      glint.pos.set(s.g[0], s.g[1], s.g[2]).addScaledVector(glint.vel, age);
    }
  }
}
