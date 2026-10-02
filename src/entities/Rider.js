import * as THREE from 'three';
import { CONFIG } from '../config.js';
import {
  DEG, UP, clamp, lerp, approach, damp, dampFactor, easeInOut, smoothstep, wrapAngle, dirFromYawPitch, rightFromYaw, rand, yawOf,
} from '../core/math.js';

const F = CONFIG.flight;
const D = CONFIG.drift;
const G = CONFIG.ground;
const CARRY = CONFIG.rules.carry;
const SH = CONFIG.shove;
const RE = CONFIG.reach;
const RS = CONFIG.match.rocketStart;
const PH = CONFIG.physics;
const FOUL = CONFIG.rules.foul;
const BENCH_TURN = [0.7, 1];      // share of the trip to the bench over which the rider turns to face the play
const desired = new THREE.Vector3();
const flat = new THREE.Vector3();
const PINNED = { throttle: -1, strafe: 0, lift: 0, boost: false, reverse: false }; // hovering on the spot, turning only

/**
 * A player or bot. Controllers fill `intent`; the rider turns it into motion.
 * The same rules run for everyone, so AI and player play the same game.
 *
 * mode: 'fly' on the scooter · 'down' fell off, dazed · 'walk' on foot to the scooter
 *       'mount' climbing back on · 'bench' sitting out a foul
 * controller: 'ai' | 'local' (the player in this browser) | 'remote' (a LAN player, see Simulation)
 */
export class Rider {
  constructor({ id, team, role, index, number, isPlayer = false, controller = 'ai', owner = null, name, homeSide, events }) {
    Object.assign(this, { id, team, number, isPlayer, controller, owner, name, homeSide, events });
    this.slot = { role, index };      // the place in the line-up (a LAN seat)
    this.setRole(role, index);
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.forward = new THREE.Vector3(0, 0, 1);
    this.right = new THREE.Vector3(-1, 0, 0);
    this.up = new THREE.Vector3(0, 1, 0);
    this.yaw = 0;
    this.pitch = 0;
    this.speed = 0;
    this.speedFactor = 1;             // AI difficulty scales this
    this.limits = null;               // optional: restrictions of the free flight ({ noBoost, speed }, rules/restrictions.js)
    this.catchBonus = 1;              // AI wardens get a difficulty-based reach bonus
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
    this.trickRotation = new THREE.Euler();
    this.drift = { active: false, dir: 0, time: 0, stage: 0 };
    this.anim = { throw: 0, catch: 0, cheer: 0 };  // one-shot animation timers read by RiderView
    this.charge01 = 0;                // aimed-throw wind-up, set by the player controller
    this.turnRate = 0;
    this.intent = { yaw: 0, pitch: 0, throttle: 0, strafe: 0, lift: 0, boost: false, reverse: false };
    this.stats = { goals: 0, points: 0, passes: 0, steals: 0, saves: 0, loaded: 0, fired: 0, hits: 0, hit: 0, tricks: 0, typed: 0, typedQuality: 0, falls: 0 };
  }

  /** The role's numbers, and `index` among that role's riders. */
  setRole(role, index) {
    this.role = role;
    this.index = index;
    this.roleCfg = CONFIG.roles[role];
    this.mass = this.roleCfg.mass ?? 1;
  }

  get canCatch() {
    return this.roleCfg.catchRadius > 0;
  }

  /** Flying on your back, past the top of a loop. */
  get upsideDown() {
    return this.mode === 'fly' && Math.cos(this.pitch) < 0;
  }

  /** forward, right and up from the yaw and pitch (on foot the body stays upright). */
  orient() {
    const pitch = this.mode === 'fly' ? this.pitch : 0;
    dirFromYawPitch(this.yaw, pitch, this.forward);
    dirFromYawPitch(this.yaw, pitch + Math.PI / 2, this.up);
    rightFromYaw(this.yaw, this.right); // the same for any pitch: a loop does not swap sides
  }

  /** On the scooter and not stunned: can be hit, can catch. */
  get ready() {
    return this.mode === 'fly' && this.stun <= 0;
  }

  /** Nobody can hurt or tackle this rider right now (typing bubble, warden throw-out). */
  get untouchable() {
    return this.shield || this.protectedTime > 0;
  }

  /** Ready and not coasting: responds to its controller. */
  get controllable() {
    return this.ready && this.recover <= 0;
  }

  get reaching() {
    return this.reachTime > 0;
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
    this.stun = this.recover = this.invuln = this.protectedTime = this.stall = 0;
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
    if (this.mode !== 'fly' || this.stun > 0) return 0;
    return this.recover > 0 ? F.recoverTurn : 1;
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
    if (this.drift.active) dYaw -= this.drift.dir * D.carve * DEG * frameDt;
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
    const slow = this.slowFactor;
    if (this.stun > 0) {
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
    } else if (this.recover > 0) {
      this.boosting = false;
      this.endDrift(false); // a bump or a miss breaks the slide
      this.vel.multiplyScalar(Math.max(0, 1 - F.coastDrag * dt)); // coast, no grip
      this.speed = this.vel.dot(this.forward);
    } else {
      // Carrying the Comet costs top speed, boost and turbo (rules.carry); a missile hit slows everything down.
      const carry = this.hasComet ? CARRY : null;
      const idle = R.idleSpeed ?? F.cruiseSpeed;
      const sideBoost = R.boostAxes ?? 0; // roles that boost their sidestep and climb instead of flying at boost speed
      const limits = this.limits;
      const limited = limits?.speed ?? 1;
      this.boosting = i.boost && this.boost > 0.01 && !limits?.noBoost;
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
      if (this.boosting) this.boost = Math.max(0, this.boost - F.boostDrain * dt);
      target *= R.speed * this.speedFactor * slow * limited;
      if (this.turbo.time > 0) target = Math.max(target, this.turbo.speed * (carry?.turbo ?? 1) * slow * limited);
      if (this.stall > 0) {
        this.stall -= dt;
        target = Math.min(target, 0); // spluttering jets: no power yet
      }
      this.speed = approach(this.speed, target, (Math.abs(target) > Math.abs(this.speed) ? F.accel : F.brake) * dt);
      const grip = this.updateDrift(dt);
      const strafe = this.drift.active ? 0 : i.strafe; // while drifting, A/D is the drift key
      const side = (this.boosting && sideBoost ? sideBoost : 1) * slow * limited;
      desired
        .copy(this.forward)
        .multiplyScalar(this.speed)
        .addScaledVector(this.right, strafe * F.strafeSpeed * (R.strafe ?? 1) * side)
        .addScaledVector(UP, i.lift * F.climbSpeed * (R.climb ?? 1) * side);
      this.vel.lerp(desired, dampFactor(grip, dt));
    }
    this.cushion(dt, pitch);
    if (pitch.open && pitch.region.cfg.roam.infiniteBoost && !pitch.inArena(this.pos) && !this.limits?.noBoost) this.boost = 1; // free flight over the land
    else if (!this.boosting) this.boost = Math.min(1, this.boost + (R.boostRegen ?? F.boostRegen) * dt);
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
    const grip = this.roleCfg.grip ?? F.grip;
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
      this.turbo.time = D.turboTime[d.stage - 1];
      this.events.emit('drift:turbo', { rider: this, stage: d.stage });
    }
  }

  /** Near the ground the scooter flares by itself, so only a steep, fast dive throws you off. */
  cushion(dt, pitch) {
    if (this.stun > 0 || this.vel.y >= 0) return;
    const height = this.pos.y - pitch.groundAt(this.pos);
    if (height >= G.cushionHeight) return;
    const k = 1 - clamp((height - F.minAltitude) / (G.cushionHeight - F.minAltitude), 0, 1);
    this.vel.y = Math.min(0, this.vel.y + G.cushion * k * dt);
  }

  updateWalk(dt, pitch) {
    const i = this.intent;
    const speed = G.walkSpeed * (pitch.inWater(this.pos) ? G.waterWalk : 1);
    flat.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)).multiplyScalar(i.throttle).addScaledVector(this.right, i.strafe);
    if (flat.lengthSq() > 1) flat.normalize();
    this.vel.lerp(flat.multiplyScalar(speed), dampFactor(10, dt));
    this.pos.addScaledVector(this.vel, dt);
    pitch.confine(this.pos, this.vel);
    pitch.clearFlat(this.pos, PH.riderRadius);
    this.pos.y = pitch.groundAt(this.pos) + G.standHeight;
    const dx = this.scooterPos.x - this.pos.x;
    const dz = this.scooterPos.z - this.pos.z;
    if (dx * dx + dz * dz < G.pickupRadius ** 2) {
      this.mode = 'mount';
      this.modeTime = G.mountTime;
      this.vel.set(0, 0, 0);
    }
  }

  updateGrounded(dt, pitch) {
    this.modeTime -= dt;
    this.vel.set(0, 0, 0);
    if (this.mode === 'bench') {
      this.rideToBench(dt);
      if (this.modeTime <= 0) {
        this.takeOff(G.takeoffSpeed * 0.5);
        this.invuln = G.benchInvuln;
        this.events.emit('rider:unbenched', { rider: this });
      }
    } else if (this.mode === 'down' && this.modeTime <= 0) {
      // Get up facing the scooter, so walking to it is just "hold W".
      this.mode = 'walk';
      this.pos.y = pitch.groundAt(this.pos) + G.standHeight;
      this.yaw = yawOf(flat.set(this.scooterPos.x - this.pos.x, 0, this.scooterPos.z - this.pos.z));
      this.pitch = 0;
    } else if (this.mode === 'mount' && this.modeTime <= 0) {
      this.pos.set(this.scooterPos.x, this.scooterPos.y + G.standHeight + G.mountLift, this.scooterPos.z);
      this.takeOff(G.takeoffSpeed);
      this.events.emit('rider:mounted', { rider: this });
    }
  }

  takeOff(upSpeed) {
    this.mode = 'fly';
    this.speed = 0;
    this.pitch = 0.2;
    this.vel.set(0, upSpeed, 0);
  }

  /** Sent off: an arc through the air to the bench, turning to face the play at the end; then sitting on it. */
  rideToBench(dt) {
    const trip = this.benchTrip;
    const seated = yawOf(flat.set(-this.benchSpot.x, 0, -this.benchSpot.z));
    if (trip.t >= trip.time) {
      this.pos.copy(this.benchSpot);
      this.yaw = seated;
      return;
    }
    trip.t = Math.min(trip.time, trip.t + dt);
    const k = easeInOut(trip.t / trip.time);
    this.pos.lerpVectors(trip.from, this.benchSpot, k).y += Math.sin(Math.PI * k) * FOUL.benchArc;
    this.yaw = wrapAngle(trip.yaw + wrapAngle(seated - trip.yaw) * smoothstep(BENCH_TURN[0], BENCH_TURN[1], k));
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
      if (this.stun > 0 || -this.vel.y > G.crashSpeed) {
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

  /** Thrown off the scooter: dazed, then walks to where the scooter landed. */
  fall(pitch) {
    const slide = clamp(Math.hypot(this.vel.x, this.vel.z) * G.slideShare, G.scooterSlide[0], G.scooterSlide[1]);
    flat.set(this.vel.x, 0, this.vel.z);
    if (flat.lengthSq() < 0.01) flat.set(this.forward.x, 0, this.forward.z);
    flat.normalize();
    const floor = pitch.groundAt(this.pos);
    this.scooterPos.set(this.pos.x, floor, this.pos.z).addScaledVector(flat, slide); // the scooter slides on
    pitch.confine(this.scooterPos);
    pitch.clearFlat(this.scooterPos, G.pickupRadius); // never inside a house, so you can walk to it
    this.scooterPos.y = pitch.groundAt(this.scooterPos);
    this.scooterYaw = rand(0, Math.PI * 2);
    this.mode = 'down';
    this.modeTime = G.dazeTime;
    this.stun = this.recover = this.shoveTime = this.reachTime = 0;
    this.shield = false;
    this.trick = null;
    this.trickRotation.set(0, 0, 0);
    this.drift.active = false;
    this.pos.y = floor + G.lieHeight;
    this.vel.set(0, 0, 0);
    this.speed = 0;
    this.pitch = 0;
    this.stats.falls++;
    this.events.emit('rider:fell', { rider: this });
  }

  /** Sent off for a foul: flies to the bench at the side of the pitch in `travel` seconds, then sits out `seconds`. */
  sendToBench(spot, seconds, travel = 0) {
    this.report('sendToBench', spot, seconds, travel);
    this.mode = 'bench';
    this.modeTime = seconds + travel;
    this.benchSpot.copy(spot);
    Object.assign(this.benchTrip, { time: travel, t: 0, yaw: yawOf(flat.subVectors(spot, this.pos).setY(0)) });
    this.benchTrip.from.copy(this.pos);
    this.vel.set(0, 0, 0);
    this.speed = 0;
    this.pitch = 0;
    this.glide = null;
    this.rideToBench(0);
    this.stun = this.recover = this.shoveTime = this.reachTime = 0;
    this.shield = false;
    this.trick = null;
    this.trickRotation.set(0, 0, 0);
    this.drift.active = false;
    this.turbo.time = 0;
  }

  stunBy(push, seconds = F.stunTime) {
    this.report('stunBy', push, seconds);
    this.stun = seconds;
    this.trick = null;
    this.trickRotation.set(0, 0, 0);
    this.drift.active = false;
    this.shield = false;
    this.speed *= 0.3;
    this.vel.addScaledVector(push, F.knockback);
  }

  clearStun() {
    this.report('clearStun');
    this.stun = 0;
  }

  // ── Knocks from outside (collisions). On the LAN server these are also sent to the rider's owner. ──
  nudge(dir, amount) {
    this.report('nudge', dir, amount);
    this.pos.addScaledVector(dir, amount);
  }

  push(dir, amount) {
    this.report('push', dir, amount);
    this.vel.addScaledVector(dir, amount);
  }

  /** A hit changes the speed the scooter keeps: pushed on or held back by `delta` (m/s), then only `keep` of it is left. */
  hitSpeed(delta, keep) {
    this.report('hitSpeed', delta, keep);
    this.speed = (this.speed + delta) * keep;
  }

  /** A collision ends a ram; it counts as a hit (no clumsy miss afterwards). */
  endShove() {
    this.report('endShove');
    if (this.shoveTime > 0) this.shoveHit = true;
    this.shoveTime = 0;
  }

  addRecover(seconds) {
    this.report('addRecover', seconds);
    this.recover = Math.max(this.recover, seconds);
  }

  /** Hit by a missile: top speed, boost and moves × `factor` for `seconds`. */
  slowBy(factor, seconds) {
    this.report('slowBy', factor, seconds);
    this.slow.factor = factor;
    this.slow.time = Math.max(this.slow.time, seconds);
  }

  /** Caught the Comet: reach done, no recovery after a dive, catch animation. */
  caught() {
    this.report('caught');
    if (this.reaching) {
      this.reachHit = true;
      this.reachTime = 0;
    }
    if (this.trick) this.trick.caught = true;
    this.anim.catch = CONFIG.animation.catch;
  }

  /** Records an outside effect for the LAN player owning this rider (no-op everywhere else). */
  report(name, ...args) {
    if (this.outbox) this.outbox.push([name, args.map((a) => (a?.isVector3 ? [a.x, a.y, a.z] : a))]);
  }

  /** Applies an effect recorded by the server to this (local) rider. */
  applyEffect([name, args]) {
    const allowed = ['stunBy', 'clearStun', 'nudge', 'push', 'hitSpeed', 'endShove', 'addRecover', 'slowBy', 'caught', 'reachSucceeded', 'sendToBench', 'placeAt', 'glideTo'];
    if (!allowed.includes(name)) return;
    this[name](...args.map((a) => (Array.isArray(a) ? new THREE.Vector3(...a) : a)));
  }

  // ── Rocket start (Mario Kart style) ──────────────────────────────────────
  /** During the countdown: remembers how long before GO the throttle went down (and stayed down). */
  trackKickoff(pressed, timeToGo) {
    if (!pressed) this.kickoff.pressedAt = null;
    else if (this.kickoff.pressedAt === null) this.kickoff.pressedAt = timeToGo;
  }

  /** At GO: a well-timed throttle gives a turbo, holding it too early makes the jets splutter. */
  launchKickoff(kind = this.kickoffKind()) {
    this.kickoff.pressedAt = null;
    if (kind === 'perfect' || kind === 'good') {
      const k = kind === 'perfect' ? 0 : 1;
      this.turbo.speed = RS.turboSpeed[k];
      this.turbo.time = RS.turboTime[k];
    } else if (kind === 'stall') {
      this.stall = RS.stallTime;
    }
    if (kind !== 'none') this.events.emit('kickoff', { rider: this, kind });
    return kind;
  }

  kickoffKind() {
    const t = this.kickoff.pressedAt;
    if (t === null) return 'none';
    if (t > RS.stallBefore) return 'stall';
    if (t <= RS.perfect[0] && t >= RS.perfect[1]) return 'perfect';
    if (t >= RS.good[1]) return 'good';
    return 'none';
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
    for (const k in this.cooldowns) this.cooldowns[k] = Math.max(0, this.cooldowns[k] - dt);
    for (const k in this.anim) this.anim[k] = Math.max(0, this.anim[k] - dt);
    if (this.mode === 'bench') {
      this.modeTime -= dt;
      if (this.modeTime <= 0) this.mode = 'fly';
    }
  }

  startShove(dir) {
    if (!this.controllable || this.cooldowns.shove > 0 || this.hasComet) return false;
    this.endDrift(false);
    this.shoveTime = SH.time;
    this.cooldowns.shove = SH.cooldown;
    this.shoveDir.copy(dir).normalize();
    this.shoveHit = false;
    this.events.emit('shove', { rider: this });
    return true;
  }

  startReach(target = null) {
    if (!this.controllable || this.cooldowns.reach > 0) return false;
    this.reachTime = RE.time;
    this.cooldowns.reach = RE.cooldown;
    this.reachHit = false;
    this.reachTarget = target;
    this.events.emit('reach', { rider: this });
    return true;
  }

  reachSucceeded() {
    this.report('reachSucceeded');
    this.reachHit = true;
    this.reachTime = 0;
  }

  handPosition(out) {
    const s = CONFIG.graphics.riderScale;
    return out
      .copy(this.pos)
      .addScaledVector(this.forward, 0.75 * s)
      .addScaledVector(this.right, 0.5 * s)
      .addScaledVector(this.up, 0.5 * s);
  }

}
