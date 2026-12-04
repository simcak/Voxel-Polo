import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { clamp, lerp, vec3, wrapAngle } from '../core/math.js';
import { Rider } from '../entities/Rider.js';
import { pitchFor } from '../world/Pitch.js';
import { Tricks, trickRotation } from '../control/Tricks.js';
import { NET, beaconState, packRider, slotName, unpackEvent, unpackRider } from './protocol.js';

const M = CONFIG.match;
/** What a rider's scooter looks like: its skin and parts (a change rebuilds the view). */
const scooterKey = (r) => JSON.stringify([r.skinId, r.loadout]);
const FOUL = CONFIG.rules.foul;
const PEN = CONFIG.rules.penalty;
const TRICKS = CONFIG.tricks.list;
const STEP = 1 / 60;
const LOCAL_STATS = ['tricks', 'falls', 'typed', 'typedQuality']; // counted in this page, the rest on the server
const AMMO = { quality: 0, power: 0 }; // stands for a missile on another rider's rails (only the server knows its numbers)

/** Fills a rider's rails up (or empties them) to `count` missiles. */
function syncAmmo(rider, count) {
  while (rider.ammo.length < count) rider.ammo.push(AMMO);
  rider.ammo.length = Math.min(rider.ammo.length, count);
}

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
    this.snaps = [];          // { st, riders: Map(id → unpacked) } recent snapshots for interpolation (st: server clock)
    this.latest = null;       // the newest snapshot as received
    this.latestSt = 0;
    this.clock = 0;           // local seconds since the match was joined
    this.gaps = [];           // this clock minus the server's of the last snapshots (see syncClock)
    this.offset = 0;
    this.sendTimer = 0;
    this.send = null;         // (packedRider) → sends the own rider to the server
    this.penalty = null;      // a penalty shot as the server runs it: { team, shooter, keeper, setup, time, shot }
    this.dayTime = null;      // the time of day as the server keeps it
  }

  activate() {
    const { ctx } = this;
    this.active = true;
    ctx.sim = this;
    ctx.match = this.match;
    ctx.tricks = this.tricks;
  }

  /**
   * Builds the same line-up as the server (ids, numbers and order come from it), on the pitch the page has when it is
   * that arena's already. Bots come without a name (each page names them in its language); others wear their skin.
   */
  setup(setup, you, send) {
    this.activate();
    const { ctx } = this;
    this.send = send;
    ctx.pitch = pitchFor(ctx.pitch, setup);
    const { pitch } = ctx;
    ctx.riders = setup.riders.map((d) => {
      const mine = d.owner === you;
      const count = CONFIG.lineup[d.role] ?? 1;
      const name = mine ? CONFIG.ui.texts.playerName : d.name ?? slotName(d.slot.role, d.slot.index);
      const r = new Rider({
        id: d.id, team: d.team, role: d.slot.role, index: d.slot.index, number: d.number, name,
        isPlayer: mine, controller: mine ? 'local' : 'net', owner: d.owner, homeSide: pitch.defendSide(d.team), events: ctx.events,
      });
      r.skinId = d.skinId ?? null;
      r.setLoadout(d.gear);
      r.human = !mine && d.owner !== null && d.owner !== undefined;
      if (d.at) r.placeAt(new THREE.Vector3(d.at[0], d.at[1], d.at[2]), d.at[3]);
      else r.placeAt(pitch.formation(d.team, d.role, d.index, count), pitch.attackSign(d.team) > 0 ? Math.PI / 2 : -Math.PI / 2);
      return r;
    });
    ctx.player = ctx.riders.find((r) => r.isPlayer) ?? null;
    ctx.comet.reset(new THREE.Vector3(0, M.kickoffHeight * pitch.heightScale, 0));
    ctx.beacons.forEach((b) => b.reset());
    ctx.missiles = [];
    ctx.time = 0;
    this.match.reset(pitch.teams);
    this.snaps = [];
    this.latest = null;
    this.clock = 0;
    this.gaps = [];
    this.offset = 0;
    this.penalty = null;
    this.phase = setup.phase ?? 'countdown';
    this.phaseTime = 0;
    pitch.setOpen(false);
    ctx.events.emit('sim:setup', { riders: ctx.riders });
  }

  /**
   * Who plays which rider now (the server's `roster`: people come and go during a match): people by their name, on
   * their skin and parts, bots by their place in the line-up. Returns the riders whose scooter changed (their views are
   * built again).
   */
  applyRoster(riders) {
    const byId = new Map(riders.map((d) => [d.id, d]));
    const changed = [];
    for (const r of this.ctx.riders) {
      if (r === this.ctx.player) continue;
      const person = byId.get(r.id);
      r.name = person ? person.name : slotName(r.slot.role, r.slot.index);
      r.human = !!person;
      const before = scooterKey(r);
      if (person) {
        r.skinId = person.skinId ?? null;
        r.setLoadout(person.gear);
      } else {
        r.skinId = null; // a bot flies on with the scooter's parts, in the team colours
      }
      if (scooterKey(r) !== before) changed.push(r);
    }
    return changed;
  }

  /** The people of the match but you, for the names over their riders. */
  tags() {
    return this.ctx.riders.filter((r) => r.human && r !== this.ctx.player).map((r) => ({ id: r.id, name: r.name, pos: r.pos }));
  }

  /** A player now controlled by someone else (or a bot) keeps showing up through snapshots. */
  byId(id) {
    return id === null || id === undefined || id < 0 ? null : this.ctx.riders.find((r) => r.id === id) ?? null;
  }

  get countdownLeft() {
    return this.phase === 'countdown' ? Math.max(0, M.countdown - this.phaseTime) : 0;
  }

  /** Missiles may be loaded and fired (as the server sees it): open play, no penalty shot. */
  get armed() {
    return this.phase === 'play' && !this.penalty;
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
    const st = s.st ?? this.clock; // an older server stamps no clock: when the snapshot came
    this.syncClock(st);
    this.snaps.push({ st, riders });
    while (this.snaps.length > 12) this.snaps.shift();
    this.latest = s;
    this.latestSt = st;

    // Match state
    const m = this.match;
    ctx.pitch.teams.forEach((t, i) => (m.score[t] = s.sc[i] ?? 0));
    m.clock = s.cl;
    m.over = !!s.ov;
    m.winner = s.ov?.winner ?? null;
    m.reason = s.ov?.reason ?? null;
    this.phaseTime = s.pt;
    if (s.dt !== undefined) this.dayTime = s.dt;
    if (s.ph !== this.phase) this.setPhase(s.ph);

    // Who holds what (the page needs these at once, for hints and the throw buttons)
    const holder = this.byId(s.c[6]);
    for (const r of ctx.riders) r.hasComet = r === holder;
    ctx.comet.holder = holder;
    ctx.comet.dead = !!s.c[7];
    const p = ctx.player;
    if (p && s.you) {
      p.protectedTime = s.you.protectedTime;
      syncAmmo(p, s.you.ammo);
    }
    if (p && s.stats) for (const [k, v] of Object.entries(s.stats)) if (!LOCAL_STATS.includes(k)) p.stats[k] = v;
    this.applyBalls(s);
    this.applyPenalty(s.pen);

    // What happened to my rider on the server (knocks, stuns, the bench), then the events.
    if (p && s.fx) for (const fx of s.fx) p.applyEffect(fx);
    for (const e of s.ev ?? []) {
      const [type, payload] = unpackEvent(e, ctx, vec3);
      ctx.events.emit(type, payload);
    }
  }

  setPhase(phase) {
    const was = this.phase;
    this.phase = phase;
    if (was === 'countdown' && phase === 'play') this.ctx.player?.launchKickoff();
    this.ctx.events.emit('phase', { phase });
  }

  /** Beacons as the server has them; missiles in the air as plain bodies (the server flies the real ones). */
  applyBalls(s) {
    const { ctx } = this;
    s.b.forEach((a, i) => {
      const b = ctx.beacons[i];
      if (!b) return;
      b.pos.set(a[0], a[1], a[2]);
      b.state = beaconState(a[3]);
      b.claimedBy = this.byId(a[4]);
    });
    const known = new Map(ctx.missiles.map((m) => [m.id, m]));
    ctx.missiles = s.m.map((a) => {
      const m = known.get(a[0]) ?? { id: a[0], pos: new THREE.Vector3(), vel: new THREE.Vector3(), alive: true };
      m.from = [a[1], a[2], a[3]];
      m.vel.set(a[4], a[5], a[6]);
      m.team = ctx.pitch.teams[a[7]];
      m.target = this.byId(a[8]);
      return m;
    });
  }

  /** A penalty shot: my rider stands still, or takes the shot pinned to the spot, or keeps goal. */
  applyPenalty(pen) {
    const { ctx } = this;
    const shooter = pen ? this.byId(pen[0]) : null;
    this.penalty = shooter ? { team: shooter.team, shooter, keeper: this.byId(pen[1]), setup: pen[2], time: pen[3], shot: !!pen[4] } : null;
    const p = ctx.player;
    if (!p) return;
    const P = this.penalty;
    const standing = !!P && p !== P.keeper && p.mode !== 'bench';
    p.pinned = !!P && p === P.shooter;
    p.frozen = standing && !(p.pinned && P.setup <= 0);
  }

  /**
   * The server stamps every snapshot with its own clock (`st`, seconds of its simulation). How far that runs behind this
   * page's clock is the smallest gap of the last `NET.clockWindow` snapshots (the ones that came quickest), so the riders
   * move on the server's even beat: a snapshot held up on the way (Wi-Fi, the internet, a slow frame here) or a few
   * coming at once no longer jerk them about. The gap follows a slower or faster connection within the window.
   */
  syncClock(st) {
    this.gaps.push(this.clock - st);
    if (this.gaps.length > NET.clockWindow) this.gaps.shift();
    this.offset = Math.min(...this.gaps);
  }

  /** Now on the server's clock (as far as the quickest snapshots tell). */
  get serverNow() {
    return this.clock - this.offset;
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
    const t = this.serverNow - NET.interpDelay;
    let a = this.snaps[0];
    let b = this.snaps[this.snaps.length - 1];
    for (let i = 0; i < this.snaps.length - 1; i++) {
      if (this.snaps[i].st <= t && this.snaps[i + 1].st >= t) {
        a = this.snaps[i];
        b = this.snaps[i + 1];
        break;
      }
    }
    const k = b.st > a.st ? clamp((t - a.st) / (b.st - a.st), 0, 1) : 1;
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
      Object.assign(r, { boosting: ob.boosting, shield: ob.shield, atHalfLine: ob.atHalfLine, tumbling: ob.tumbling });
      r.stagger = lerp(oa.stagger ?? ob.stagger, ob.stagger, k);
      Object.assign(r, { stun: ob.stun, recover: ob.recover, protectedTime: ob.protectedTime, charge01: ob.charge01 });
      Object.assign(r, { shoveTime: ob.shoveTime, reachTime: ob.reachTime, invuln: ob.invuln, boost: ob.boost });
      Object.assign(r.anim, ob.anim);
      Object.assign(r.drift, ob.drift);
      r.turbo.time = ob.turbo;
      r.slow.time = ob.slow;
      r.slow.factor = ob.slowFactor;
      syncAmmo(r, ob.ammo);
      r.scooterPos.set(...ob.scooterPos);
      r.scooterYaw = ob.scooterYaw;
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
    const age = Math.min(this.serverNow - this.latestSt, NET.maxExtrapolate);
    const { comet } = ctx;
    if (comet.holder) {
      comet.holder.handPosition(comet.pos);
      comet.vel.copy(comet.holder.vel);
    } else {
      comet.vel.set(s.c[3], s.c[4], s.c[5]);
      comet.pos.set(s.c[0], s.c[1], s.c[2]).addScaledVector(comet.vel, age);
      comet.pos.y = Math.max(comet.radius, comet.pos.y - 0.5 * CONFIG.balls.comet.gravity * age * age);
    }
    for (const m of ctx.missiles) m.pos.set(...m.from).addScaledVector(m.vel, age);
  }
}
