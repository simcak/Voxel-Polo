import { CONFIG } from '../../src/config.js';
import { Simulation } from '../../src/core/Simulation.js';
import { runCommand } from '../../src/control/commands.js';
import { FORWARDED_EVENTS, packBalls, packEvent, packRider, r2, unpackRider } from '../../src/net/protocol.js';
import { SERVER_CONFIG } from '../config.js';

const M = SERVER_CONFIG.match;
const STEP = 1 / M.stepHz;
const CLOCK_DIGITS = 1000;      // the clock in a snapshot is rounded to milliseconds
const TRICKS = CONFIG.tricks.list;

/**
 * One match on the server (LAN, ONLINE). The Simulation is the referee: bots, balls, collisions, rules and the
 * score all live here. Every human rider is 'remote': its browser flies it and sends its state,
 * this copies that state in, simulates everything around it and sends back what happened to it
 * (knocks, stuns, the bench) as effects. `humans`: [{ team, role, index, name, owner, skinId, gear }].
 */
export class MatchHost {
  constructor({ teams, pitchSize, arena, difficulty, humans }) {
    this.options = { teams, pitchSize, arena, difficulty };
    this.ctx = {};
    this.sim = new Simulation(this.ctx);
    this.sim.setup({ teams, pitchSize, arena, difficulty, humans: humans.map((h) => ({ ...h, controller: 'remote' })) });
    for (const r of this.ctx.riders) if (r.controller === 'remote') r.outbox = [];
    this.pending = [];                      // events waiting for the next snapshot: { ev, skip }
    for (const type of FORWARDED_EVENTS) {
      this.ctx.events.on(type, (e) => {
        // A player's own fall already happened in their browser; everyone else hears about it.
        const skip = type === 'rider:fell' ? e.rider?.owner ?? null : null;
        this.pending.push({ ev: packEvent(type, e), skip });
      });
    }
    this.acc = 0;
    this.steps = 0;
    this.overFor = 0;
  }

  get phase() {
    return this.sim.phase;
  }

  riderOf(owner) {
    return this.ctx.riders.find((r) => r.owner === owner && r.controller === 'remote') ?? null;
  }

  /**
   * What a joining page needs to build the same line-up (ids and order match the server; roles and places as they are
   * now). Bots have no name: every page names them in its own language.
   */
  setupMessage() {
    return {
      ...this.options,
      phase: this.sim.phase,
      riders: this.ctx.riders.map((r) => ({
        id: r.id, team: r.team, slot: r.slot, role: r.role, index: r.index, number: r.number, owner: r.owner,
        name: r.controller === 'ai' ? null : r.name, skinId: r.controller === 'ai' ? null : r.skinId ?? null, gear: r.loadout,
        at: [r2(r.pos.x), r2(r.pos.y), r2(r.pos.z), r2(r.yaw)],
      })),
    };
  }

  /** A player ({ name, skinId, gear }) takes over the bot of a place ({ team, role, index }) mid-match. */
  join(owner, { name, skinId, gear }, { team, role, index }) {
    if (this.riderOf(owner)) return this.riderOf(owner);
    const r = this.ctx.riders.find((x) => x.team === team && x.slot.role === role && x.slot.index === index && x.controller === 'ai');
    if (!r) return null;
    r.controller = 'remote';
    r.owner = owner;
    r.name = name;
    r.skinId = skinId;
    r.setLoadout(gear);
    r.outbox = [];
    r.shield = false;
    return r;
  }

  /** The player left: a bot flies on from where they were. */
  leave(owner) {
    const r = this.riderOf(owner);
    if (!r) return;
    r.outbox = null;
    this.sim.releaseRider(r);
  }

  /** A player's own rider, as flown in their browser. The server keeps what it owns (stun, bench, the Comet, missiles). */
  applyState(owner, packed) {
    const r = this.riderOf(owner);
    if (!r || !Array.isArray(packed)) return;
    const o = unpackRider(packed);
    const wasFlying = r.mode === 'fly';
    const benched = r.mode === 'bench' && r.modeTime > 0;
    r.pos.set(...o.pos);
    r.vel.set(...o.vel);
    r.yaw = o.yaw;
    r.pitch = o.pitch;
    r.orient(); // forward, right and up: the push of a hit and the side of a bump depend on them
    r.speed = o.speed;
    if (!benched) {
      r.mode = o.mode;
      r.modeTime = o.modeTime;
    }
    if (wasFlying && r.mode === 'down') this.ctx.events.emit('rider:fell', { rider: r });
    if (r.mode !== 'fly') r.tumbling = false; // thrown off by a missile (the server's call), now on the ground
    this.takeClimb(r, o.stagger);
    r.boosting = o.boosting;
    r.shield = o.shield;
    r.atHalfLine = o.atHalfLine;
    if (o.trick && TRICKS[o.trick]) {
      if (r.trick?.key !== o.trick) r.trick = { key: o.trick, def: TRICKS[o.trick], t: o.trickT, caught: false };
      else r.trick.t = o.trickT;
    } else {
      r.trick = null;
    }
    Object.assign(r.drift, o.drift);
    r.scooterPos.set(...o.scooterPos);
    r.scooterYaw = o.scooterYaw;
    r.charge01 = o.charge01;
    r.anim.throw = Math.max(r.anim.throw, o.anim.throw);
    r.shoveTime = o.shoveTime;
    r.reachTime = o.reachTime;
    r.turnRate = o.turnRate;
    r.invuln = Math.max(r.invuln, o.invuln);
    r.boost = o.boost;
    r.turbo.time = o.turbo;
    r.stun = Math.max(r.stun, o.stun);
    r.recover = Math.max(r.recover, o.recover);
    r.remoteAge = 0;
  }

  /**
   * The player types his way back into the saddle in his browser: the server takes the shorter climb that is left,
   * but no faster than missiles.stagger.minTime from the hit (and keeps the side he hangs off).
   */
  takeClimb(r, stagger) {
    if (!r.stagger || typeof stagger !== 'number') return;
    const floor = Math.max(0, 1 - r.staggerAge / CONFIG.missiles.stagger.minTime);
    const left = Math.max(floor, Math.min(Math.abs(r.stagger), Math.abs(stagger)));
    r.stagger = left > 0 ? Math.sign(r.stagger) * left : 0;
  }

  command(owner, name, payload) {
    const r = this.riderOf(owner);
    if (r) runCommand(this.ctx, r, name, payload ?? {});
  }

  /** Advances the match on the wall clock. Returns true when snapshots are due. */
  tick(elapsed) {
    this.acc = Math.min(this.acc + elapsed, M.maxCatchUpSec);
    let due = false;
    while (this.acc >= STEP) {
      this.acc -= STEP;
      this.sim.step(STEP);
      this.steps++;
      if (this.steps % M.snapshotEverySteps === 0) due = true;
    }
    if (this.sim.phase === 'over') this.overFor += elapsed;
    return due;
  }

  /** Riders and balls go to everyone; effects and events are per page. */
  snapshotBase() {
    const { ctx, sim } = this;
    const m = ctx.match;
    const pen = sim.penalty;
    return {
      st: Math.round((this.steps / M.stepHz) * CLOCK_DIGITS) / CLOCK_DIGITS, // the server's clock, for the pages' timing
      pen: pen ? [pen.shooter.id, pen.keeper?.id ?? -1, r2(pen.setup), r2(pen.time), pen.after !== null ? 1 : 0] : null,
      time: ctx.time,
      ph: sim.phase,
      pt: sim.phaseTime,
      cl: m.clock,
      sc: ctx.pitch.teams.map((t) => m.score[t]),
      ov: m.over ? { winner: m.winner, reason: m.reason } : null,
      r: ctx.riders.map(packRider),
      ...packBalls(ctx),
    };
  }

  snapshotFor(base, owner) {
    const r = this.riderOf(owner);
    const fx = r?.outbox?.length ? r.outbox.splice(0) : undefined;
    const ev = this.pending.filter((p) => p.skip !== owner).map((p) => p.ev);
    const extra = { ev };
    if (fx) extra.fx = fx;
    if (r) extra.you = { id: r.id, protectedTime: r.protectedTime, ammo: r.ammo.length };
    if (r && (this.sim.phase === 'ending' || this.sim.phase === 'over')) extra.stats = r.stats; // for the end screen
    return { ...base, ...extra };
  }

  clearPending() {
    this.pending.length = 0;
  }

  /** Final numbers for the end screen. */
  stats() {
    return this.ctx.riders.map((r) => ({ id: r.id, ...r.stats }));
  }

  /** Who plays which rider now (people come and go during a match): the people's riders by id. */
  roster() {
    return this.ctx.riders.filter((r) => r.controller === 'remote').map((r) => ({ id: r.id, owner: r.owner, name: r.name, skinId: r.skinId ?? null, gear: r.loadout }));
  }
}
