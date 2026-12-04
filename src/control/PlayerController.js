import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { DEG, clamp, lerp } from '../core/math.js';
import { AimWindow } from './AimWindow.js';
import {
  armed, assistTarget, bestPassTarget, bestShotSpot, hitSide, isProtectedWarden, leadDirection, missileTargets, shoveTarget,
} from './actions.js';

const K = CONFIG.controls;
const C = CONFIG.balls.comet;
const MS = CONFIG.missiles;
const T = CONFIG.typing;
const RE = CONFIG.reach;
const D = CONFIG.drift;
const TX = CONFIG.ui.texts;
const ZERO = new THREE.Vector3();
const hand = new THREE.Vector3();
const aimDir = new THREE.Vector3();
const aimPoint = new THREE.Vector3();
const tmp = new THREE.Vector3();
const arr = (v) => [v.x, v.y, v.z];

const angleFactor = (a, b) => lerp(T.angleMin, 1, (a.dot(b) + 1) / 2);

/**
 * Turns keyboard + mouse into the player's rider intent and ball commands.
 *
 * Mouse: move = steer · left button = the one action that fits the moment (see planPrimary),
 * shown under the crosshair · hold V = look around without changing course.
 * Ball actions go out as commands (ctx.command): the local Simulation or the LAN server runs them.
 */
export class PlayerController {
  constructor(ctx, cameraRig) {
    this.ctx = ctx;
    this.cam = cameraRig;
    this.aim = new AimWindow(ctx);
    ctx.aim = this.aim;
    ctx.aimRay = (out) => this.aimRay(out);
    this.charge = 0;
    this.charging = false;
    this.beacon = null;                  // the beacon whose word we type
    this.lookAnchor = null;
    this.primary = null;                 // what the left button would do right now
    this.power = { value: 0, time: 0 };  // last typed power, shown briefly as a gauge
    this.cruise = false;                 // the throttle stays on without holding its key (controls.keys.cruise)
    this.clock = 0;                      // seconds of real time, for the trick buffer
    this.trickQueue = null;              // { key, until }: a trick pressed before it could start (controls.trickBuffer)
    ctx.events.on('beacon:claim', ({ rider, beacon }) => rider === ctx.player && this.startLoading(beacon));
    ctx.events.on('missile:fire', ({ rider, missile }) => rider === ctx.player && missile && this.cam.track(missile, MS.cameraFollow));
  }

  /** Runs a ball command for the player's rider (locally, or on the LAN server while we animate it here). */
  command(name, payload) {
    const r = this.ctx.player;
    if (this.ctx.remote && r && (name === 'throw' || name === 'throwAt')) {
      r.anim.throw = CONFIG.animation.throw;
      r.charge01 = 0;
    }
    return this.ctx.command?.(name, payload);
  }

  reset() {
    this.interrupt();
    this.charge = 0;
    this.charging = false;
    this.primary = null;
    this.lookAnchor = null;
    this.power.time = 0;
    this.cruise = false;
    this.trickQueue = null;
  }

  /**
   * Stops any typed action (pause, stun, fall, goal). A beacon being loaded is lost, unless `keepBeacon` (a goal: the
   * gunner's word has nothing to do with the Comet, so he types on).
   */
  interrupt({ keepBeacon = false } = {}) {
    const { ctx } = this;
    const r = ctx.player;
    this.aim.cancel();
    this.charging = false;
    this.charge = 0;
    if (r) r.charge01 = 0;
    if (keepBeacon && this.beacon) return;
    ctx.typing.cancel();
    if (this.beacon && r) this.command('load', { beacon: this.beacon.index, success: false });
    this.beacon = null;
    if (r) r.shield = false;
  }

  /** Direction of the crosshair: screen centre, or the cursor when it steers like a joystick. */
  aimRay(out) {
    const { camera, input } = this.ctx;
    if (input.joystickActive && input.mouse.inside) {
      camera.updateMatrixWorld();
      return out.set(input.mouse.x, -input.mouse.y, 0.5).unproject(camera).sub(camera.position).normalize();
    }
    return camera.getWorldDirection(out);
  }

  clearIntent() {
    const i = this.ctx.player.intent;
    i.yaw = i.pitch = i.throttle = i.strafe = i.lift = 0;
    i.boost = i.reverse = false;
  }

  /** No control this frame (menu, end screen, paused LAN match). */
  idle() {
    this.ctx.input.takeMouseDelta();
    this.clearIntent();
    this.cam.freeLooking = false;
    this.primary = null;
  }

  /** No controls, the scooter braking to a hover (the match menu open in the arena while the LAN plays on). */
  hover() {
    this.idle();
    this.ctx.player.intent.throttle = -1;
  }

  /** The keys that move the player's rider: [backwards, forwards] actions per axis (a warden has his own). */
  get axes() {
    return this.ctx.player.roleCfg.axes ?? K.axes;
  }

  /** Countdown: only the throttle counts (a well-timed W gives a rocket start). */
  updateCountdown() {
    const { input } = this.ctx;
    this.idle();
    this.ctx.player.intent.throttle = input.isDown(this.axes.throttle[1]) ? 1 : 0;
  }

  update(realDt) {
    const { input, player: r, typing, settings } = this.ctx;
    const mouse = input.takeMouseDelta();
    const i = r.intent;
    this.clock += realDt;
    this.aim.update(realDt);
    this.power.time = Math.max(0, this.power.time - realDt);
    this.primary = null;

    // Mouse: steer, or look around while the look key is held.
    const invert = settings.invertY ? -1 : 1;
    const sens = settings.mouseSensitivity * DEG;
    let yaw = -mouse.dx * sens;
    let pitch = -mouse.dy * sens * invert;
    const joystick = input.joystickActive;
    if (joystick) {
      const dz = K.joystickDeadzone;
      const axis = (a) => (Math.sign(a) * Math.max(0, Math.abs(a) - dz)) / (1 - dz);
      yaw -= axis(input.mouse.x) * K.joystickRate * DEG * realDt;
      pitch -= axis(input.mouse.y) * K.joystickRate * DEG * realDt * invert;
    }
    // While you cannot fly (bench, lying dazed, climbing on) the mouse simply looks around.
    const grounded = r.mode === 'bench' || r.mode === 'down' || r.mode === 'mount';
    const looking = grounded || (input.lookHeld && (r.mode === 'fly' || r.mode === 'walk'));
    this.cam.freeLooking = looking;
    if (looking) {
      if (joystick) {
        // No mouse lock: the cursor's travel since the look started turns the view.
        if (!this.lookAnchor || input.lookPressed) {
          const byButton = K.freeLookButtons.some((b) => input.mousePressed(b));
          const from = byButton ? input.lookFrom : input.mouse;
          this.lookAnchor = { x: from.x, y: from.y, yaw: this.cam.lookYaw, pitch: this.cam.lookPitch };
        }
        const a = this.lookAnchor;
        const JL = K.joystickLook;
        this.cam.setLook(a.yaw - (input.mouse.x - a.x) * JL.yaw * DEG, a.pitch - (input.mouse.y - a.y) * JL.pitch * DEG * invert);
      } else {
        this.cam.addLook(yaw, pitch);
      }
      yaw = pitch = 0;
    } else {
      this.lookAnchor = null;
    }
    yaw += input.axis('turnRight', 'turnLeft') * K.keyTurnRate * DEG * realDt;
    pitch += input.axis('pitchDown', 'pitchUp') * K.keyTurnRate * DEG * realDt;

    this.clearIntent();
    this.updateClimb();
    if (r.frozen) return; // standing still through a penalty shot
    if (r.mode === 'walk') {
      i.yaw = yaw;
      i.pitch = pitch;
      i.throttle = input.axis('back', 'forward');
      i.strafe = input.axis('left', 'right');
      return;
    }
    if (!r.ready) return;
    i.yaw = r.upsideDown ? -yaw : yaw; // on your back, the mouse still turns the way the screen does
    i.pitch = pitch;                   // (the rider scales both down while coasting, flight.recoverTurn)
    if (typing.active) return; // the keyboard is typing; the mouse still steers

    const primaryDown = input.mouseDown(0) || input.isDown('action');
    const primaryPressed = input.mousePressed(0) || input.wasPressed('action');
    if (this.aim.active) {
      this.primary = { kind: 'pick' };
      if (primaryPressed) this.aim.click();
      return;
    }
    if (!r.controllable) return;

    const axes = this.axes;
    if (input.wasPressed('cruise')) this.cruise = !this.cruise;
    if (input.isDown(axes.throttle[0])) this.cruise = false; // braking ends the cruise
    i.throttle = this.cruise ? 1 : input.axis(...axes.throttle);
    i.reverse = i.throttle < 0; // wardens fly backwards once stopped
    i.strafe = input.axis(...axes.strafe);
    i.lift = input.axis(...axes.lift);
    i.boost = input.isDown('boost');
    for (const key of Object.keys(CONFIG.tricks.list)) {
      if (K.keys[key] && input.wasPressed(key)) this.trickQueue = { key, until: this.clock + K.trickBuffer };
    }
    const queued = this.trickQueue; // a dive pressed during the last one starts the moment it can
    if (queued && (this.ctx.tricks.start(r, queued.key) || this.clock >= queued.until)) this.trickQueue = null;

    if (input.wasPressed('typePass') && !this.charging) {
      if (r.hasComet) this.startTypedThrow();
      else if (r.canCatch) this.notice(TX.needComet);
      if (typing.active) return;
    }
    if (r.hasComet) {
      this.handleComet(realDt, primaryDown, primaryPressed);
      return;
    }
    this.charging = false;
    this.charge = r.charge01 = 0;
    this.primary = this.planPrimary();
    if (primaryPressed) this.doPrimary(this.primary);
  }

  notice(text) {
    this.ctx.events.emit('notice', { text });
  }

  // ── Left button without the Comet ────────────────────────────────────────
  /** A rival under the crosshair and close enough to ram (never a protected warden). */
  ramTarget() {
    const { ctx } = this;
    const r = ctx.player;
    this.aimRay(aimDir);
    const rival = shoveTarget(ctx, r, ctx.camera.position, aimDir);
    return rival && r.cooldowns.shove <= 0 ? rival : null;
  }

  /** A ram at the rival under the crosshair; `side` when it would hit him from the side (and knock the Comet loose). */
  ramPlan() {
    const rival = this.ramTarget();
    return rival ? { kind: 'ram', target: rival, side: hitSide(this.ctx.player.pos, rival) >= CONFIG.ai.ramSide } : null;
  }

  /** A gunner with a loaded missile: the rival under the crosshair to fire it at (locked on). */
  fireTarget() {
    const { ctx } = this;
    const r = ctx.player;
    if (!r.ammo.length || r.cooldowns.fire > 0 || !armed(ctx)) return null;
    return assistTarget(ctx.camera.position, this.aimRay(aimDir), missileTargets(ctx, r), MS.homing.cone);
  }

  /**
   * The ball comes first: a loose Comet close enough to reach for, or a missile for the rival under the crosshair.
   * Otherwise a rival under the crosshair is rammed. Returns null when a click would do nothing useful.
   */
  planPrimary() {
    const { ctx } = this;
    const r = ctx.player;
    if (r.roleCfg.missiles) {
      const target = this.fireTarget();
      if (target) return { kind: 'fire', target };
    } else if (r.canCatch) {
      const c = ctx.comet;
      const reach = r.roleCfg.catchRadius * RE.cometMultiplier * RE.tryRange;
      if (!c.holder && !c.dead && c.pos.distanceTo(r.pos) < reach) return { kind: 'reach' };
    }
    return this.ramPlan();
  }

  doPrimary(plan) {
    const { ctx } = this;
    const r = ctx.player;
    if (!plan) return;
    if (plan.kind === 'fire') {
      this.command('fire', { target: plan.target.id });
    } else if (plan.kind === 'ram') {
      r.startShove(tmp.copy(plan.target.pos).addScaledVector(plan.target.vel, CONFIG.shove.lead).sub(r.pos), plan.target);
    } else if (plan.kind === 'reach') {
      r.startReach(ctx.comet.pos);
    }
  }

  // ── Comet handling (striker, warden) ─────────────────────────────────────
  /** Where the crosshair meets the rival goal (pulled into its face), or null when it does not point at it. */
  goalAimPoint(out) {
    const { ctx } = this;
    const A = K.goalAim;
    return ctx.pitch.goalAim(ctx.pitch.rivalGoalOf(ctx.player.team), ctx.camera.position, this.aimRay(aimDir), A.margin, A.inside, out);
  }

  /** A teammate close to the crosshair: the left button passes to them (assisted and accurate). */
  passTarget() {
    const { ctx } = this;
    const r = ctx.player;
    const mates = ctx.riders.filter((m) => m !== r && m.team === r.team && m.canCatch && m.ready);
    return assistTarget(ctx.camera.position, this.aimRay(aimDir), mates, K.passAssist);
  }

  /**
   * Teammate under the crosshair: a click passes to them. Otherwise an aimed throw:
   * press, hold to wind up, release. A button already held when the Comet arrives does nothing.
   */
  handleComet(realDt, down, pressed) {
    const r = this.ctx.player;
    const mate = this.charging || r.pinned ? null : this.passTarget(); // a penalty is a shot, not a pass
    if (pressed && mate) {
      this.command('throwAt', { receiver: mate.id, quality: 0.97, power: 1 });
      return;
    }
    if (pressed) {
      this.charging = true;
      this.charge = 0;
    }
    this.primary = mate ? { kind: 'pass', target: mate } : { kind: this.charging ? 'charge' : 'throw' };
    if (!this.charging) return;
    if (down) {
      this.charge = Math.min(1, this.charge + realDt / C.chargeTime);
      r.charge01 = this.charge;
      return;
    }
    this.aimedThrow();
    this.charging = false;
    this.charge = r.charge01 = 0;
  }

  /** Teammates a typed pass may go to (the rival goal is aimed at with the crosshair, see goalAimPoint). */
  throwTargets() {
    const { ctx } = this;
    const r = ctx.player;
    return ctx.riders.filter((m) => m !== r && m.team === r.team && m.canCatch && m.ready);
  }

  /** Aimed throw: at the rival goal where the crosshair meets it, otherwise freely down the crosshair. */
  aimedThrow() {
    const { ctx } = this;
    const r = ctx.player;
    const cam = ctx.camera;
    const speed = lerp(C.throwMin, C.throwMax, this.charge);
    r.handPosition(hand);
    let dir;
    if (this.goalAimPoint(aimPoint)) {
      dir = leadDirection(hand, aimPoint, ZERO, speed, C.drag);
    } else {
      // Free aim: a point down the crosshair, lifted to cancel the Comet's drop.
      this.aimRay(aimDir);
      const t = K.freeAim / speed;
      aimPoint.copy(cam.position).addScaledVector(aimDir, K.freeAim).y += 0.5 * C.gravity * t * t;
      dir = aimPoint.sub(hand).normalize();
    }
    this.command('throw', { dir: arr(dir), speed });
  }

  /** What T suggests right now: a shot from outside the crease, otherwise a pass. */
  typedThrowPlan() {
    const { ctx } = this;
    const r = ctx.player;
    const goalTarget = () => ({ pos: bestShotSpot(ctx, r.team), vel: ZERO, name: TX.target, team: ctx.pitch.otherTeam(r.team) });
    const range = ctx.pitch.frontDistance(r.pos, ctx.pitch.otherTeam(r.team));
    if (r.pinned) return { kind: 'shot', target: goalTarget() };
    if (ctx.pitch.canScoreFrom(r.pos, r.team) && range < CONFIG.rules.creaseDepth + CONFIG.ai.shotRange) return { kind: 'shot', target: goalTarget() };
    const mate = bestPassTarget(ctx, r);
    return mate ? { kind: 'pass', target: mate } : { kind: 'shot', target: goalTarget() };
  }

  startTypedThrow() {
    const { ctx } = this;
    const r = ctx.player;
    const plan = this.typedThrowPlan();
    r.shield = T.bubble;
    ctx.typing.start({
      distance: plan.target.pos.distanceTo(r.pos),
      kind: plan.kind,
      label: plan.target.name,
      onDone: (quality, { reason, speed01 }) => {
        if (!r.hasComet || !r.ready) return this.interrupt();
        if (reason !== 'done') {
          r.shield = false;
          this.command('drop');
          return;
        }
        this.showPower(speed01);
        this.aim.open({
          kind: plan.kind,
          candidates: this.throwTargets(),
          fallback: plan.target,
          aimPoint: () => (this.goalAimPoint(aimPoint) ? { pos: aimPoint.clone(), vel: ZERO, name: TX.target } : null),
          power: speed01,
          onResolve: (target, timing) => {
            r.shield = false;
            if (!r.hasComet || !r.ready) return;
            r.handPosition(hand);
            const q = clamp(quality * timing * angleFactor(r.forward, tmp.subVectors(target.pos, hand).normalize()), 0, 1);
            r.stats.typed++;
            r.stats.typedQuality += q;
            const mate = target.team === r.team ? target : null;
            this.command('throwAt', { point: arr(target.pos), vel: arr(target.vel ?? ZERO), quality: q, power: speed01, receiver: mate?.id ?? null });
            ctx.events.emit('typed:resolve', { rider: r, quality: q });
          },
        });
      },
    });
  }

  // ── Hanging off the scooter after a hit: type a word to climb back on ────────
  /**
   * While the player hangs off the scooter (missiles.stagger), the keyboard types a word: every right letter climbs a
   * share of what is left, the last one the rest. Without it he climbs back on his own, slower.
   */
  updateClimb() {
    const { player: r, typing } = this.ctx;
    const climbing = typing.active && typing.kind === 'climb';
    if (!r.stagger) {
      if (climbing) typing.cancel();
      return;
    }
    if (climbing) return;
    typing.cancel();
    typing.start({
      length: CONFIG.missiles.stagger.word,
      kind: 'climb',
      limit: Infinity, // over when he is back in the saddle, however he got there
      onKey: (typed, length) => r.climb(Math.abs(r.stagger) / (length - typed + 1)),
      onDone: (quality, { reason }) => reason === 'done' && r.climb(1),
    });
  }

  // ── Beacons (gunner): type the word to load a missile ─────────────────────
  /** Claimed a beacon: type its word (in a typing bubble) to load a missile; too slow and it is lost. */
  startLoading(beacon) {
    const { ctx } = this;
    const r = ctx.player;
    this.beacon = beacon;
    r.shield = T.bubble;
    ctx.typing.start({
      length: CONFIG.beacons.word,
      kind: 'load',
      onDone: (quality, { reason, speed01 }) => {
        this.beacon = null;
        r.shield = false;
        const success = reason === 'done' && r.ready;
        if (success) {
          r.stats.typed++;
          r.stats.typedQuality += quality;
        }
        this.command('load', { beacon: beacon.index, success, quality, power: speed01 });
      },
    });
  }

  showPower(value) {
    this.power.value = value;
    this.power.time = T.gaugeTime + T.aimWindow;
  }

  // ── Context hints for the HUD: keys into CONFIG.ui.hints plus template values ──
  hints(phase) {
    const { ctx } = this;
    const r = ctx.player;
    if (phase === 'countdown') return [{ key: 'rocket' }];
    if (phase === 'roam') return this.roamHints(r);
    const pen = ctx.sim?.penalty;
    if (pen) {
      if (r === pen.shooter) return [{ key: pen.setup > 0 ? 'penaltyReady' : 'penaltyShoot', vars: { seconds: Math.ceil(pen.time) } }];
      if (r === pen.keeper) return [{ key: 'penaltyKeep' }, { key: 'dives' }];
      return [{ key: 'penaltyWatch', vars: { name: pen.shooter.name } }];
    }
    if (r.mode === 'down' || r.mode === 'walk') return [{ key: 'fallen' }];
    if (r.mode === 'mount') return [{ key: 'mount' }];
    if (r.mode === 'bench') return [{ key: 'bench', vars: { seconds: Math.ceil(r.modeTime) } }];
    if (r.stun > 0 || r.tumbling) return [{ key: 'stunned' }];
    if (r.stagger) return [{ key: 'staggered' }];
    const plan = this.primary;
    const ram = plan?.kind === 'ram' ? { key: 'shove', vars: { name: plan.target.name } } : null;
    const lines = [];
    if (r.protectedTime > 0) lines.push({ key: 'holdOut', vars: { seconds: Math.ceil(r.protectedTime) } });
    if (r.canCatch) {
      if (r.hasComet) {
        lines.push({ key: 'throw' });
        if (ctx.pitch.canScoreFrom(r.pos, r.team)) lines.push({ key: 'typeShot' });
        else lines.push({ key: 'tooClose' }, { key: 'typePass' });
      } else if (plan?.kind === 'reach') {
        lines.push({ key: 'reach' });
      } else if (ram) {
        lines.push(ram);
      } else {
        const holder = ctx.comet.holder;
        lines.push({ key: holder && holder.team === r.team ? 'getOpen' : 'catch' });
      }
      if (r.role === 'warden') lines.push({ key: 'warden' }, { key: 'dives' });
    } else if (r.roleCfg.missiles) {
      if (this.beacon) lines.push({ key: 'loading' });
      else if (plan?.kind === 'fire') lines.push({ key: 'fire', vars: { name: plan.target.name } });
      else if (r.ammo.length) lines.push({ key: 'armed', vars: { ammo: r.ammo.length, max: MS.max } });
      if (!this.beacon && r.ammo.length < MS.max) lines.push({ key: 'findBeacon' });
      if (ram) lines.push(ram);
    }
    const rivalWarden = ctx.riders.find((x) => x.team !== r.team && x.role === 'warden' && x.ready);
    if (rivalWarden && rivalWarden.pos.distanceTo(r.pos) < 18 && isProtectedWarden(ctx, rivalWarden)) lines.push({ key: 'protectedWarden' });
    const early = ctx.match.clock < 40;
    if (early && r.role !== 'warden' && !r.drift.active && Math.abs(r.turnRate) > D.minTurnRate * DEG && r.speed > D.minSpeed) lines.push({ key: 'drift' });
    if (early || this.cam.freeLooking) lines.push({ key: 'look' });
    return lines.slice(0, 3);
  }

  /** Flying around a city: how to get back to the menu, the way back on after a fall. */
  roamHints(r) {
    const R = this.ctx.pitch.region.cfg.roam;
    const lines = [{ key: 'roam', vars: { city: R.city } }];
    if (r.mode === 'walk' || r.mode === 'down') lines.unshift({ key: 'fallen' });
    return lines;
  }

  get chargeLevel() {
    return this.charging ? clamp(this.charge, 0, 1) : 0;
  }
}
