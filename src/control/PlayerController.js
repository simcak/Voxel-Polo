import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { DEG, clamp, lerp, pick, scatterDirection } from '../core/math.js';
import { fmt } from '../ui/text.js';
import { AimWindow } from './AimWindow.js';
import { assistTarget, bestPassTarget, bestShotHoop, isProtectedWarden, leadDirection, pickBatTarget, shoveTarget } from './actions.js';

const K = CONFIG.controls;
const C = CONFIG.balls.comet;
const B = CONFIG.bat;
const T = CONFIG.typing;
const RE = CONFIG.reach;
const D = CONFIG.drift;
const GF = CONFIG.glintFinale;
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
    this.lockedStinger = null;
    this.lookAnchor = null;
    this.primary = null;                 // what the left button would do right now
    this.power = { value: 0, time: 0 };  // last typed power, shown briefly as a gauge
    ctx.events.on('glint:grab', ({ rider }) => rider === ctx.player && this.startCode());
    ctx.events.on('bat', ({ rider, stinger }) => rider === ctx.player && this.cam.track(stinger, B.cameraFollow));
  }

  /** Runs a ball command for the player's rider (locally, or on the LAN server while we animate it here). */
  command(name, payload) {
    const r = this.ctx.player;
    if (this.ctx.remote && r) {
      if (name === 'throw' || name === 'throwAt') {
        r.anim.throw = CONFIG.animation.throw;
        r.charge01 = 0;
      }
      if (name === 'swing' || name === 'swatLaunch') r.swing();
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
  }

  /** Stops any typed action (pause, stun, fall, goal). A held Glint slips away. */
  interrupt() {
    const { ctx } = this;
    const r = ctx.player;
    ctx.typing.cancel();
    this.aim.cancel();
    if (this.lockedStinger && r) this.command('swatRelease', { stinger: this.lockedStinger.index });
    this.lockedStinger = null;
    this.charging = false;
    this.charge = 0;
    if (r) {
      r.shield = false;
      r.charge01 = 0;
    }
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

  /** Countdown: only the throttle counts (a well-timed W gives a rocket start). */
  updateCountdown() {
    const { input } = this.ctx;
    this.idle();
    this.ctx.player.intent.throttle = input.isDown('forward') ? 1 : 0;
  }

  update(realDt) {
    const { input, player: r, typing, settings } = this.ctx;
    const mouse = input.takeMouseDelta();
    const i = r.intent;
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
    if (r.mode === 'walk') {
      i.yaw = yaw;
      i.pitch = pitch;
      i.throttle = input.axis('back', 'forward');
      i.strafe = input.axis('left', 'right');
      return;
    }
    if (!r.ready) return;
    i.yaw = yaw;     // the rider scales turning down while coasting (flight.recoverTurn)
    i.pitch = pitch;
    if (typing.active) return; // the keyboard is typing; the mouse still steers

    const primaryDown = input.mouseDown(0) || input.isDown('action');
    const primaryPressed = input.mousePressed(0) || input.wasPressed('action');
    if (this.aim.active) {
      this.primary = { kind: 'pick' };
      if (primaryPressed) this.aim.click();
      return;
    }
    if (!r.controllable) return;

    i.throttle = input.axis('back', 'forward');
    i.reverse = i.throttle < 0; // wardens fly backwards once stopped
    i.strafe = input.axis('left', 'right');
    i.lift = input.axis('down', 'up');
    i.boost = input.isDown('boost');
    for (const key of Object.keys(CONFIG.tricks.list)) {
      if (K.keys[key] && input.wasPressed(key)) this.ctx.tricks.start(r, key);
    }

    if (input.wasPressed('typePass') && !this.charging) {
      if (r.hasComet) this.startTypedThrow();
      else if (r.role === 'swatter') this.startTypedSwat();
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

  /**
   * The ball comes first: a Stinger in bat reach, the Glint or a loose Comet close enough to reach for.
   * Otherwise a rival under the crosshair is rammed. Returns null when a click would do nothing useful.
   */
  planPrimary() {
    const { ctx } = this;
    const r = ctx.player;
    if (r.role === 'swatter') {
      if (this.stingerInReach(B.reach)) return { kind: 'swing' };
      const rival = this.ramTarget();
      return rival ? { kind: 'ram', target: rival } : { kind: 'swing', idle: true };
    }
    if (r.role === 'tracker') {
      const g = ctx.glint;
      if (g.visible && !g.heldBy && g.pos.distanceTo(r.pos) < RE.glintRadius * RE.tryRange) return { kind: 'grab' };
    } else if (r.canCatch) {
      const c = ctx.comet;
      const reach = r.roleCfg.catchRadius * RE.cometMultiplier * RE.tryRange;
      if (!c.holder && !c.dead && c.pos.distanceTo(r.pos) < reach) return { kind: 'reach' };
    }
    const rival = this.ramTarget();
    return rival ? { kind: 'ram', target: rival } : null;
  }

  doPrimary(plan) {
    const { ctx } = this;
    const r = ctx.player;
    if (!plan) return;
    if (plan.kind === 'swing') {
      if (r.cooldowns.swing <= 0) this.command('swing', { aim: arr(this.aimRay(aimDir)) });
    } else if (plan.kind === 'ram') {
      r.startShove(tmp.copy(plan.target.pos).addScaledVector(plan.target.vel, 0.15).sub(r.pos));
    } else if (plan.kind === 'grab') {
      r.startReach(ctx.glint.pos);
    } else if (plan.kind === 'reach') {
      r.startReach(ctx.comet.pos);
    }
  }

  // ── Comet handling (striker, warden) ─────────────────────────────────────
  /** A teammate close to the crosshair: the left button passes to them (assisted and accurate). */
  passTarget() {
    const { ctx } = this;
    const r = ctx.player;
    const mates = ctx.riders.filter((m) => m !== r && m.team === r.team && m.canCatch && m.ready && ctx.pitch.inArena(m.pos));
    return assistTarget(ctx.camera.position, this.aimRay(aimDir), mates, K.passAssist);
  }

  /**
   * Teammate under the crosshair: a click passes to them. Otherwise an aimed throw:
   * press, hold to wind up, release. A button already held when the Comet arrives does nothing.
   */
  handleComet(realDt, down, pressed) {
    const r = this.ctx.player;
    const mate = this.charging ? null : this.passTarget();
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

  throwTargets() {
    const { ctx } = this;
    const r = ctx.player;
    const mates = ctx.riders.filter((m) => m !== r && m.team === r.team && m.canCatch && m.ready);
    const hoops = ctx.pitch.attackedHoops(r.team).map((h) => ({ pos: h.pos, vel: ZERO, name: `${h.points}-pt hoop`, hoop: h }));
    return [...mates, ...hoops];
  }

  aimedThrow() {
    const { ctx } = this;
    const r = ctx.player;
    const cam = ctx.camera;
    this.aimRay(aimDir);
    const speed = lerp(C.throwMin, C.throwMax, this.charge);
    const hoops = ctx.pitch.attackedHoops(r.team).map((h) => ({ pos: h.pos, vel: ZERO }));
    const target = assistTarget(cam.position, aimDir, hoops, K.aimAssist);
    r.handPosition(hand);
    let dir;
    if (target) {
      dir = leadDirection(hand, target.pos, target.vel, speed, C.drag);
    } else {
      // Free aim: a point 35 m down the crosshair, lifted to cancel the Comet's drop.
      const t = 35 / speed;
      aimPoint.copy(cam.position).addScaledVector(aimDir, 35).y += 0.5 * C.gravity * t * t;
      dir = aimPoint.sub(hand).normalize();
    }
    this.command('throw', { dir: arr(dir), speed });
  }

  /** What T suggests right now: a shot from outside the crease, otherwise a pass. */
  typedThrowPlan() {
    const { ctx } = this;
    const r = ctx.player;
    const hoopTarget = () => {
      const hoop = bestShotHoop(ctx, r.team);
      return { pos: hoop.pos, vel: ZERO, name: `${hoop.points}-pt hoop`, hoop };
    };
    const range = ctx.pitch.frontDistance(r.pos, ctx.pitch.otherTeam(r.team));
    if (ctx.pitch.canScoreFrom(r.pos, r.team) && range < CONFIG.rules.creaseDepth + CONFIG.ai.shotRange) return { kind: 'shot', target: hoopTarget() };
    const mate = bestPassTarget(ctx, r);
    return mate ? { kind: 'pass', target: mate } : { kind: 'shot', target: hoopTarget() };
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

  // ── Bat (swatter) ────────────────────────────────────────────────────────
  stingerInReach(radius) {
    const r = this.ctx.player;
    let best = null;
    let bestD = radius;
    for (const s of this.ctx.stingers) {
      if (s.lockedBy || (s.launched && s.launchTeam === r.team)) continue;
      const d = s.pos.distanceTo(r.pos);
      if (d < bestD) {
        bestD = d;
        best = s;
      }
    }
    return best;
  }

  /**
   * Typed swat: lock a Stinger, type, then click a rival. Typing speed = how fast it chases,
   * clicking a rival = a guided missile that locks on hard (a barrel roll still shakes it off).
   */
  startTypedSwat() {
    const { ctx } = this;
    const r = ctx.player;
    const stinger = this.stingerInReach(T.swatLockRadius);
    if (!stinger) {
      this.notice(fmt(TX.needStinger, { meters: T.swatLockRadius }));
      return;
    }
    const fallback = pickBatTarget(ctx, r, Infinity);
    if (!fallback) return;
    if (this.command('swatLock', { stinger: stinger.index }) === false) return;
    this.lockedStinger = stinger;
    r.shield = T.bubble;
    ctx.typing.start({
      distance: fallback.pos.distanceTo(r.pos),
      kind: 'swat',
      label: fallback.name,
      onDone: (quality, { reason, speed01 }) => {
        if (reason !== 'done' || !r.ready) {
          this.interrupt();
          return;
        }
        this.showPower(speed01);
        this.aim.open({
          kind: 'swat',
          candidates: ctx.riders.filter((e) => e.team !== r.team && e.ready),
          fallback,
          power: speed01,
          onResolve: (target, timing, { clicked }) => {
            r.shield = false;
            this.lockedStinger = null;
            const rival = target.team && target.team !== r.team ? target : null;
            const speed = lerp(B.powerMin, B.powerMax, speed01);
            const dir = leadDirection(stinger.pos, target.pos, target.vel ?? ZERO, speed, false);
            const q = clamp(quality * timing * angleFactor(tmp.subVectors(stinger.pos, r.pos).normalize(), dir), 0, 1);
            scatterDirection(dir, (1 - q) * T.maxAimError * DEG);
            const turn = rival ? (clicked ? B.homing.clickedTurn : B.homing.typedTurn) : 0;
            this.command('swatLaunch', { stinger: stinger.index, dir: arr(dir), speed, target: rival?.id ?? null, turn });
            ctx.events.emit('typed:resolve', { rider: r, quality: q });
            r.stats.typed++;
            r.stats.typedQuality += q;
          },
        });
      },
    });
  }

  showPower(value) {
    this.power.value = value;
    this.power.time = T.gaugeTime + T.aimWindow;
  }

  // ── Tracker finale: type the code to seal the catch ──────────────────────
  startCode() {
    const { ctx } = this;
    const r = ctx.player;
    if (!r || ctx.glint.heldBy !== r) return;
    const line = pick(GF.lines);
    r.shield = T.bubble;
    ctx.typing.start({
      text: line,
      strict: true,
      limit: GF.baseTime + GF.perChar * line.length,
      kind: 'code',
      onDone: (quality, { reason }) => {
        r.shield = false;
        this.command('code', { success: reason === 'done' });
      },
    });
  }

  // ── Context hints for the HUD: keys into CONFIG.ui.hints plus template values ──
  hints(phase) {
    const { ctx } = this;
    const r = ctx.player;
    if (phase === 'countdown') return [{ key: 'rocket' }];
    if (r.mode === 'down' || r.mode === 'walk') return [{ key: 'fallen' }];
    if (r.mode === 'mount') return [{ key: 'mount' }];
    if (r.mode === 'bench') return [{ key: 'bench', vars: { seconds: Math.ceil(r.modeTime) } }];
    if (r.stun > 0) return [{ key: 'stunned' }];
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
      if (r.role === 'warden') lines.push({ key: 'dives' }, { key: 'warden' });
    } else if (r.role === 'swatter') {
      if (this.stingerInReach(T.swatLockRadius)) lines.push({ key: 'swing' }, { key: 'typeSwat' });
      else lines.push(ram ?? { key: 'findStinger' });
    } else if (r.role === 'tracker') {
      const g = ctx.glint;
      if (!g.active) lines.push({ key: 'glintWait' });
      else if (!g.visible) lines.push({ key: 'glintHidden' });
      else if (plan?.kind === 'grab') lines.push({ key: 'grab' });
      else lines.push({ key: 'glintChase' });
      if (ram) lines.push(ram);
    }
    const rivalWarden = ctx.riders.find((x) => x.team !== r.team && x.role === 'warden' && x.ready);
    if (rivalWarden && rivalWarden.pos.distanceTo(r.pos) < 18 && isProtectedWarden(ctx, rivalWarden)) lines.push({ key: 'protectedWarden' });
    const early = ctx.match.clock < 40;
    if (early && r.role !== 'warden' && !r.drift.active && Math.abs(r.turnRate) > D.minTurnRate * DEG && r.speed > D.minSpeed) lines.push({ key: 'drift' });
    if (early || this.cam.freeLooking) lines.push({ key: 'look' });
    return lines.slice(0, 3);
  }

  get chargeLevel() {
    return this.charging ? clamp(this.charge, 0, 1) : 0;
  }
}
