import * as THREE from 'three';
import { CONFIG } from '../config.js';
import {
  DEG, UP, clamp, lerp, approach, damp, dampFactor, easeInOut, wrapAngle, dirFromYawPitch, rightFromYaw,
} from '../core/math.js';
import { groundPart } from './rider/ground.js';
import { knocksPart } from './rider/knocks.js';
import { movesPart } from './rider/moves.js';
import { roleConfig } from '../rules/kits.js';
import { STOCK, normalizeLoadout, perfOf } from '../rules/gear.js';

const F = CONFIG.flight;
const D = CONFIG.drift;
const G = CONFIG.ground;
const CARRY = CONFIG.rules.carry;
const SH = CONFIG.shove;
const RE = CONFIG.reach;
const PH = CONFIG.physics;
const ST = CONFIG.missiles.stagger;
const KO = CONFIG.missiles.knock;
const desired = new THREE.Vector3();
const PINNED = { throttle: -1, strafe: 0, lift: 0, boost: false, reverse: false }; // hovering on the spot, turning only

/**
 * A player or bot. Controllers fill `intent`; the rider turns it into motion.
 * The same rules run for everyone, so AI and player play the same game.
 *
 * mode: 'fly' on the scooter · 'down' fell off, dazed · 'walk' on foot to the scooter
 *       'mount' climbing back on · 'bench' sitting out a foul
 * Flying, a missile can leave him hanging off the scooter (`stagger`) or falling to the ground with it (`tumbling`).
 * controller: 'ai' | 'local' (the player in this browser) | 'remote' (a LAN player, see Simulation)
 */
export class Rider {
  constructor({ id, team, role, index, number, isPlayer = false, controller = 'ai', owner = null, name, homeSide, events }) {
    Object.assign(this, { id, team, number, isPlayer, controller, owner, name, homeSide, events });
    this.slot = { role, index };      // the place in the line-up (a LAN seat)
    this.setLoadout(STOCK);
    this.setRole(role, index);
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.forward = new THREE.Vector3(0, 0, 1);
    this.right = new THREE.Vector3(-1, 0, 0);
    this.up = new THREE.Vector3(0, 1, 0);
    this.side = new THREE.Vector3(-1, 0, 0); // where the right sidestep goes: `right`, or along the goal line (goalFrame)
    this.yaw = 0;
    this.pitch = 0;
    this.speed = 0;
    this.speedFactor = 1;             // AI difficulty scales this
    this.boost = 0.4;
    this.boosting = false;
    this.turbo = { time: 0, speed: 0 };
    this.edge = '';                   // 'wall' while pushing against the edge of the flight area
    this.atHalfLine = false;          // a warden pushing against the centre line

    this.mode = 'fly';
    this.modeTime = 0;
    this.scooterPos = new THREE.Vector3();
    this.scooterYaw = 0;
    this.benchSpot = new THREE.Vector3();
    this.benchTrip = { from: new THREE.Vector3(), time: 0, t: 0, yaw: 0 }; // flying to the bench after a foul
    this.glide = null;                // gliding to a spot (penalty shot line-up): { from, to, fromYaw, toYaw, fromPitch, t, time }
    this.stun = 0;
    this.recover = 0;                 // coasting without control (after a miss or a hard bump)
    this.stagger = 0;                 // hanging off the scooter after a missile: how much of the climb back is left (1..0),
    this.staggerAge = 0;              //   its sign the side he hangs off (+ right); seconds since the hit
    this.tumbling = false;            // thrown off by a missile: falling to the ground with the scooter
    this.invuln = 0;
    this.shield = false;              // typing bubble
    this.protectedTime = 0;           // a warden's protected throw-out
    this.frozen = false;              // standing still through a penalty shot: no control, no physics
    this.pinned = false;              // a penalty shooter: turns and throws, but hovers on the spot
    this.stall = 0;                   // a botched rocket start: the jets splutter
    this.slow = { time: 0, factor: 1 }; // hit by a missile: top speed × factor for a while
    this.kickoff = { pressedAt: null };
    this.hasComet = false;
    this.outbox = null;               // LAN server: effects to send to the player who owns this rider

    this.cooldowns = { catch: 0, fire: 0, trick: 0, shove: 0, reach: 0 };
    this.ammo = [];                   // a gunner's loaded missiles: { quality, power }, at most missiles.max
    this.claiming = null;             // the beacon a gunner is typing the word of
    this.shoveTime = 0;
    this.shoveDir = new THREE.Vector3();
    this.shoveHit = false;
    this.reachTime = 0;
    this.reachHit = false;
    this.reachTarget = null;
    this.trick = null;
    this.combo = 0;
    this.comboTimer = 0;
    this.trickFresh = 1;              // how much a trick pays (tricks.fatigue): 1 rested, less after a stream of tricks
    this.trickRotation = new THREE.Euler();
    this.drift = { active: false, dir: 0, time: 0, stage: 0 };
    this.anim = { throw: 0, catch: 0, cheer: 0, spin: 0 }; // one-shot animation timers read by RiderView
    this.charge01 = 0;                // aimed-throw wind-up, set by the player controller
    this.turnRate = 0;
    this.intent = { yaw: 0, pitch: 0, throttle: 0, strafe: 0, lift: 0, boost: false, reverse: false };
    this.stats = { goals: 0, points: 0, passes: 0, steals: 0, saves: 0, loaded: 0, fired: 0, hits: 0, hit: 0, tricks: 0, typed: 0, typedQuality: 0, falls: 0 };
  }

  /** The role's numbers (the roamer of the city has its profile), and `index` among that role's riders. */
  setRole(role, index) {
    this.role = role;
    this.index = index;
    this.roleCfg = roleConfig(role);
  }

  /** The parts of the scooter (CONFIG.garage): `loadout` { slot: part id } and the multipliers they give, `perf`. */
  setLoadout(gear) {
    this.loadout = normalizeLoadout(gear);
    this.perf = perfOf(this.loadout);
  }

  /** Mass in collisions: the role's, times the weight of the parts. */
  get mass() {
    return (this.roleCfg.mass ?? 1) * this.perf.weight;
  }

  get canCatch() {
    return this.roleCfg.catchRadius > 0;
  }

  /** Flying on your back, past the top of a loop. */
  get upsideDown() {
    return this.mode === 'fly' && Math.cos(this.pitch) < 0;
  }

  /** forward, right, up and side from the yaw and pitch (on foot the body stays upright). */
  orient() {
    const pitch = this.mode === 'fly' ? this.pitch : 0;
    dirFromYawPitch(this.yaw, pitch, this.forward);
    dirFromYawPitch(this.yaw, pitch + Math.PI / 2, this.up);
    rightFromYaw(this.yaw, this.right); // the same for any pitch: a loop does not swap sides
    // The goals span z: along the goal line, towards the side of the screen `right` points to.
    if (this.roleCfg.goalFrame) this.side.set(0, 0, Math.sign(this.right.z) || 1);
    else this.side.copy(this.right);
  }

  /** On the scooter, not stunned and not falling off it: can be hit, can catch. */
  get ready() {
    return this.mode === 'fly' && this.stun <= 0 && !this.tumbling;
  }

  /** Nobody can hurt or tackle this rider right now (typing bubble, warden throw-out). */
  get untouchable() {
    return this.shield || this.protectedTime > 0;
  }

  /** Ready, not coasting and in the saddle: responds to its controller. */
  get controllable() {
    return this.ready && this.recover <= 0 && !this.stagger;
  }

  /** Seconds the climb back into the saddle takes without help (missiles.stagger.time × the role's spinShare). */
  get staggerTime() {
    return ST.time * (this.roleCfg.spinShare ?? 1);
  }

  get reaching() {
    return this.reachTime > 0;
  }

  /** In the dodge window at the start of a barrel roll: missiles miss, bumps and rams are softer. */
  get dodging() {
    return this.invuln > 0 && !!this.trick?.def.dodge;
  }

  /** Share of the top speed left: hit by a missile (slowed down for a while). */
  get slowFactor() {
    return this.slow.time > 0 ? this.slow.factor : 1;
  }

  /** Catch radius multiplier from reaching or a dive trick. */
  get catchMultiplier() {
    return Math.max(this.reaching ? RE.cometMultiplier : 1, this.trick?.def.reach ?? 1);
  }

  /** Puts the rider on the scooter at `pos`, facing `yaw`, with every action and knock cleared (kickoff, penalty shot). */
  placeAt(pos, yaw) {
    this.report('placeAt', pos, yaw);
    this.settle(pos, yaw);
  }

  /**
   * Glides to `pos`, turning to face `yaw`, over `seconds` (lining up for a penalty shot), with every action and
   * knock cleared. It moves even while frozen.
   */
  glideTo(pos, yaw, seconds) {
    this.report('glideTo', pos, yaw, seconds);
    const from = { pos: this.pos.clone(), yaw: this.yaw, pitch: this.mode === 'fly' ? this.pitch : 0 };
    this.settle(pos, yaw);
    if (seconds <= 0) return;
    this.glide = { from: from.pos, to: this.pos.clone(), fromYaw: from.yaw, toYaw: yaw, fromPitch: from.pitch, t: 0, time: seconds };
    this.updateGlide(0);
  }

  updateGlide(dt) {
    const g = this.glide;
    if (!g) return;
    g.t = Math.min(g.time, g.t + dt);
    const k = easeInOut(g.t / g.time);
    this.pos.lerpVectors(g.from, g.to, k);
    this.yaw = wrapAngle(g.fromYaw + wrapAngle(g.toYaw - g.fromYaw) * k);
    this.pitch = wrapAngle(g.fromPitch - g.fromPitch * k);
    this.orient();
    if (g.t >= g.time) this.glide = null;
  }

  /** On the scooter at `pos`, facing `yaw`, standing still with every action and knock cleared. */
  settle(pos, yaw) {
    this.pos.copy(pos);
    this.vel.set(0, 0, 0);
    this.yaw = yaw;
    this.pitch = 0;
    this.speed = 0;
    this.mode = 'fly';
    this.stun = this.recover = this.invuln = this.protectedTime = this.stall = this.stagger = 0;
    this.tumbling = false;
    this.reachTime = this.shoveTime = this.slow.time = 0;
    this.turbo.time = 0;
    this.kickoff.pressedAt = null;
    this.shield = false;
    this.trick = null;
    this.trickRotation.set(0, 0, 0);
    this.drift.active = false;
    this.hasComet = false;
    this.glide = null;
    this.orient();
  }

  /** How much of the controller's turning gets through: none while stunned or off the scooter, a little while coasting. */
  get turnAuthority() {
    if (this.mode === 'walk') return 1;
    if (!this.ready) return 0;
    return this.recover > 0 || this.stagger ? F.recoverTurn : 1;
  }

  /** Applies this frame's steering once (not per physics sub-step). A drift keeps carving by itself. */
  steer(frameDt) {
    const i = this.intent;
    const k = this.turnAuthority;
    if (k <= 0 || frameDt <= 0) {
      this.turnRate = damp(this.turnRate, 0, 8, Math.max(frameDt, 0));
      return;
    }
    let dYaw = i.yaw * k;
    if (this.drift.active) dYaw -= this.drift.dir * D.carve * this.perf.handling * DEG * frameDt;
    this.yaw = wrapAngle(this.yaw + dYaw);
    if (this.mode === 'fly') this.pitch = F.loop ? wrapAngle(this.pitch + i.pitch * k) : clamp(this.pitch + i.pitch * k, -F.maxPitch * DEG, F.maxPitch * DEG);
    else this.pitch = clamp(this.pitch + i.pitch, -0.6, 0.9); // on foot: only tilts the camera
    this.turnRate = damp(this.turnRate, dYaw / frameDt, 10, frameDt);
  }

  update(dt, pitch) {
    for (const k in this.cooldowns) this.cooldowns[k] = Math.max(0, this.cooldowns[k] - dt);
    for (const k in this.anim) this.anim[k] = Math.max(0, this.anim[k] - dt);
    this.invuln = Math.max(0, this.invuln - dt);
    this.recover = Math.max(0, this.recover - dt);
    this.turbo.time = Math.max(0, this.turbo.time - dt);
    this.slow.time = Math.max(0, this.slow.time - dt);
    this.unstagger(dt);
    if (this.reachTime > 0) {
      this.reachTime -= dt;
      if (this.reachTime <= 0 && !this.reachHit) {
        this.recover = RE.recover; // missed: coast for a moment
        this.events.emit('reach:miss', { rider: this });
      }
    }
    if (this.glide) {
      this.updateGlide(dt);
      return;
    }
    this.orient();

    if (this.mode === 'fly') this.updateFlight(dt, pitch);
    else if (this.mode === 'walk') this.updateWalk(dt, pitch);
    else this.updateGrounded(dt, pitch);
  }

  updateFlight(dt, pitch) {
    const i = this.pinned ? { ...this.intent, ...PINNED } : this.intent;
    const R = this.roleCfg;
    const P = this.perf;
    const slow = this.slowFactor;
    if (this.tumbling) {
      // Thrown off: rider and scooter drop to the ground, no control, the air slowing the sideways flight.
      this.boosting = false;
      this.speed = 0;
      this.vel.x *= Math.max(0, 1 - F.stunDrag * dt);
      this.vel.z *= Math.max(0, 1 - F.stunDrag * dt);
      this.vel.y -= KO.gravity * dt;
    } else if (this.stun > 0) {
      this.stun -= dt;
      this.boosting = false;
      this.drift.active = false;
      this.speed = approach(this.speed, 0, F.brake * F.stunBrake * dt);
      this.vel.multiplyScalar(Math.max(0, 1 - F.stunDrag * dt));
      this.vel.y -= F.stunSink * dt;
    } else if (this.shoveTime > 0) {
      this.shoveTime -= dt;
      this.vel.lerp(desired.copy(this.shoveDir).multiplyScalar(SH.speed), dampFactor(20, dt));
      if (this.shoveTime <= 0 && !this.shoveHit) this.recover = SH.missRecover;
    } else if (this.recover > 0 || this.stagger) {
      this.boosting = false;
      this.endDrift(false); // a bump, a miss or a hit breaks the slide
      this.vel.multiplyScalar(Math.max(0, 1 - F.coastDrag * dt)); // coast, no grip
      this.speed = this.vel.dot(this.forward);
    } else {
      // Carrying the Comet costs top speed, boost and turbo (rules.carry); a missile hit slows everything down.
      const carry = this.hasComet ? CARRY : null;
      const idle = R.idleSpeed ?? F.cruiseSpeed;
      const sideBoost = R.boostAxes ?? 0; // roles that boost their sidestep and climb instead of flying at boost speed
      this.boosting = i.boost && this.boost > 0.01;
      let target;
      if (this.boosting && !sideBoost) {
        target = F.boostSpeed * (carry?.boost ?? 1);
      } else if (i.throttle >= 0) {
        target = lerp(idle, R.forwardSpeed ?? F.maxSpeed, i.throttle) * (carry?.speed ?? 1);
      } else if (R.reverseSpeed && i.reverse && this.speed <= F.reverseFrom) {
        target = R.reverseSpeed * i.throttle; // negative: flying backwards
      } else {
        target = lerp(idle, F.hoverSpeed, -i.throttle);
      }
      if (this.boosting) this.boost = Math.max(0, this.boost - (F.boostDrain / P.boost) * dt);
      target *= R.speed * this.speedFactor * slow * P.speed;
      if (this.turbo.time > 0) target = Math.max(target, this.turbo.speed * (carry?.turbo ?? 1) * slow);
      if (this.stall > 0) {
        this.stall -= dt;
        target = Math.min(target, 0); // spluttering jets: no power yet
      }
      this.speed = approach(this.speed, target, (Math.abs(target) > Math.abs(this.speed) ? F.accel * P.accel : F.brake) * dt);
      const grip = this.updateDrift(dt);
      const strafe = this.drift.active ? 0 : i.strafe; // while drifting, A/D is the drift key
      const side = (this.boosting && sideBoost ? sideBoost : 1) * slow * P.handling;
      desired
        .copy(this.forward)
        .multiplyScalar(this.speed)
        .addScaledVector(this.side, strafe * F.strafeSpeed * (R.strafe ?? 1) * side)
        .addScaledVector(UP, i.lift * F.climbSpeed * (R.climb ?? 1) * side);
      this.vel.lerp(desired, dampFactor(grip, dt));
    }
    this.cushion(dt, pitch);
    if (pitch.open && pitch.region.cfg.roam.infiniteBoost && !pitch.inArena(this.pos)) this.boost = 1; // free flight over the land
    else if (!this.boosting) this.boost = Math.min(1, this.boost + (R.boostRegen ?? F.boostRegen) * P.boost * dt);
    this.pos.addScaledVector(this.vel, dt);
    this.constrain(pitch);
  }

  /**
   * Mario Kart style slide. Starts when the slide key (A/D) is held into a turn at speed,
   * then carves by itself (see steer) until the key is released: longer drifts give a stronger mini-turbo.
   * Returns the grip to use this step.
   */
  updateDrift(dt) {
    const d = this.drift;
    const i = this.intent;
    const grip = (this.roleCfg.grip ?? F.grip) * this.perf.handling;
    if (this.roleCfg.drift === false) return grip;
    if (!d.active) {
      const turnRight = -this.turnRate / DEG; // deg/s, positive when turning right
      const into = i.strafe !== 0 && Math.sign(i.strafe) === Math.sign(turnRight);
      if (into && Math.abs(turnRight) > D.minTurnRate && this.speed > D.minSpeed && !this.trick && !this.upsideDown) {
        Object.assign(d, { active: true, dir: Math.sign(i.strafe), time: 0, stage: 0 });
        this.events.emit('drift:start', { rider: this });
      }
      return grip;
    }
    d.time += dt;
    const stage = D.stages.filter((t) => d.time >= t).length;
    if (stage > d.stage) {
      d.stage = stage;
      this.events.emit('drift:stage', { rider: this, stage });
    }
    if (Math.sign(i.strafe) !== d.dir || this.speed < D.holdSpeed) {
      this.endDrift(true);
      return grip;
    }
    return D.grip;
  }

  /** Ends a drift; `reward` fires the mini-turbo earned so far. */
  endDrift(reward) {
    const d = this.drift;
    if (!d.active) return;
    d.active = false;
    if (reward && d.stage > 0) {
      this.turbo.speed = D.turboSpeed[d.stage - 1];
      this.turbo.time = D.turboTime[d.stage - 1] * this.perf.boost;
      this.events.emit('drift:turbo', { rider: this, stage: d.stage });
    }
  }

  /**
   * The edge of the flight area, the goal frames and benches, the ground, the ceiling and (for wardens, in a match)
   * the centre line. In free flight: the edge of the map and the buildings.
   */
  constrain(pitch) {
    this.edge = pitch.confine(this.pos, this.vel);
    this.hitSolid(pitch.pushOffSolids(this.pos, this.vel, PH.riderRadius, PH.restitution));
    this.atHalfLine = false;
    const ground = pitch.groundAt(this.pos);
    if (this.pos.y < ground + F.minAltitude) {
      if (this.stun > 0 || this.tumbling || -this.vel.y > G.crashSpeed) {
        this.fall(pitch);
        return;
      }
      this.pos.y = ground + F.minAltitude;
      if (this.vel.y < 0) this.vel.y = 0;
    }
    if (this.roleCfg.ownHalfOnly && !pitch.open) {
      const over = -this.pos.x * this.homeSide; // metres into the rival half
      if (over > 0) {
        if (this.vel.x * this.homeSide < 0) this.vel.x *= Math.max(0, 1 - over * 0.4);
        if (over > 3) this.pos.x = -3 * this.homeSide;
        this.atHalfLine = true;
      }
    }
  }

  /** Crashed into a goal frame or a bench (`impact`: speed into it): a bump shakes you, a hard one leaves you coasting. */
  hitSolid(impact) {
    const strength = impact * (1 + PH.restitution);
    if (strength < PH.bumpDv) return;
    this.endDrift(false);
    this.addRecover(strength >= PH.knockDv ? PH.knockRecover : PH.bumpRecover);
    this.events.emit('solid:bump', { rider: this, strength, pos: this.pos.clone() });
  }

  /**
   * LAN server: a remote rider moves in its owner's browser. Between their updates it glides on,
   * and the timers the server owns (stun, recovery, protection) run down here.
   */
  remoteTick(dt) {
    this.remoteAge = (this.remoteAge ?? 0) + dt;
    if (this.mode === 'fly' && this.remoteAge < 0.25) this.pos.addScaledVector(this.vel, dt);
    this.stun = Math.max(0, this.stun - dt);
    this.recover = Math.max(0, this.recover - dt);
    this.invuln = Math.max(0, this.invuln - dt);
    this.slow.time = Math.max(0, this.slow.time - dt);
    this.unstagger(dt);
    for (const k in this.cooldowns) this.cooldowns[k] = Math.max(0, this.cooldowns[k] - dt);
    for (const k in this.anim) this.anim[k] = Math.max(0, this.anim[k] - dt);
    if (this.mode === 'bench') {
      this.modeTime -= dt;
      if (this.modeTime <= 0) this.mode = 'fly';
    }
  }
}

// The rest of the rider, by responsibility (entities/rider/): the ground and the bench, knocks, deliberate moves.
for (const part of [groundPart, knocksPart, movesPart]) Object.defineProperties(Rider.prototype, Object.getOwnPropertyDescriptors(part));
