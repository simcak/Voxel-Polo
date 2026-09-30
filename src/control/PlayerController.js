import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { DEG, clamp, lerp, pick, scatterDirection } from '../core/math.js';
import { AimWindow } from './AimWindow.js';
import {
  assistTarget, bestPassTarget, bestShotHoop, hitSide, incomingStinger, isProtectedWarden, leadDirection, pickStingerTarget, shoveTarget,
} from './actions.js';

const K = CONFIG.controls;
const C = CONFIG.balls.comet;
const SC = CONFIG.stingerCatch;
const T = CONFIG.typing;
const RE = CONFIG.reach;
const D = CONFIG.drift;
const GF = CONFIG.glintFinale;
const AFTER_GLINT = CONFIG.rules.afterGlint;
const PICK_KEYS = ['pickRole1', 'pickRole2'];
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
    this.heldStinger = null;              // a caught Stinger being tamed
    this.lookAnchor = null;
    this.primary = null;                 // what the left button would do right now
    this.power = { value: 0, time: 0 };  // last typed power, shown briefly as a gauge
    this.roleChoice = null;              // { time } while you may pick how to play on after sealing the Glint
    ctx.events.on('glint:grab', ({ rider }) => rider === ctx.player && this.startCode());
    ctx.events.on('glint:caught', ({ rider }) => rider === ctx.player && (this.roleChoice = { time: AFTER_GLINT.choiceTime }));
    ctx.events.on('stinger:catch', ({ rider, stinger, quality }) => rider === ctx.player && this.startTaming(stinger, quality));
    ctx.events.on('stinger:throw', ({ rider, stinger }) => rider === ctx.player && this.cam.track(stinger, SC.cameraFollow));
  }

  /** Runs a ball command for the player's rider (locally, or on the LAN server while we animate it here). */
  command(name, payload) {
    const r = this.ctx.player;
    if (this.ctx.remote && r && (name === 'throw' || name === 'throwAt' || name === 'stingerThrow')) {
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
    this.roleChoice = null;
  }

  /** Stops any typed action (pause, stun, fall, goal). A held Glint slips away. */
  interrupt() {
    const { ctx } = this;
    const r = ctx.player;
    ctx.typing.cancel();
    this.aim.cancel();
    if (this.heldStinger && r && this.heldStinger.heldBy === r) this.command('stingerBreak', { stinger: this.heldStinger.index, sting: false });
    this.heldStinger = null;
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

  /** No controls, the broom braking to a hover (the match menu open in the arena while the LAN plays on). */
  hover() {
    this.idle();
    this.ctx.player.intent.throttle = -1;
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
    this.updateRoleChoice(realDt);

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
      else if (r.role === 'swatter') this.notice(TX.catchFirst);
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

  /** After sealing the Glint: the pick keys choose how you play on, until the time is up. */
  updateRoleChoice(dt) {
    const choice = this.roleChoice;
    if (!choice) return;
    if ((choice.time -= dt) <= 0) {
      this.roleChoice = null;
      return;
    }
    PICK_KEYS.forEach((key, i) => {
      if (AFTER_GLINT.roles[i] && this.ctx.input.wasPressed(key)) this.command('role', { role: AFTER_GLINT.roles[i] });
    });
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

  /**
   * The ball comes first: a Stinger coming to be caught, the Glint or a loose Comet close enough to reach for.
   * Otherwise a rival under the crosshair is rammed. Returns null when a click would do nothing useful.
   */
  planPrimary() {
    const { ctx } = this;
    const r = ctx.player;
    if (r.role === 'swatter') {
      const incoming = this.heldStinger ? null : incomingStinger(ctx, r);
      if (incoming) return { kind: 'catch', stinger: incoming.stinger, time: incoming.time };
      return this.ramPlan();
    }
    if (r.role === 'tracker') {
      const g = ctx.glint;
      if (g.visible && !g.heldBy && g.pos.distanceTo(r.pos) < RE.glintRadius * RE.tryRange) return { kind: 'grab' };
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
    if (plan.kind === 'catch') {
      r.startCatch();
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

  throwTargets() {
    const { ctx } = this;
    const r = ctx.player;
    const mates = ctx.riders.filter((m) => m !== r && m.team === r.team && m.canCatch && m.ready);
    const hoops = ctx.pitch.attackedHoops(r.team).map((h) => ({ pos: h.pos, vel: ZERO, name: TX.target, hoop: h }));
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
      return { pos: hoop.pos, vel: ZERO, name: TX.target, hoop };
    };
    const range = ctx.pitch.frontDistance(r.pos, ctx.pitch.otherTeam(r.team));
    if (r.pinned) return { kind: 'shot', target: hoopTarget() };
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

  // ── Stingers (swatter): tame a caught one by typing, then throw it ────────
  /**
   * A caught Stinger struggles in the hands: type the word to tame it (too slow and it breaks free and
   * stings), then click the rival to throw it at. Typing speed = throw speed; catch timing × typing ×
   * click timing = how true it flies; a clicked rival gets a guided missile.
   */
  startTaming(stinger, catchQuality) {
    const { ctx } = this;
    const r = ctx.player;
    this.heldStinger = stinger;
    const fallback = pickStingerTarget(ctx, r, Infinity) ?? { pos: r.pos.clone().addScaledVector(r.forward, T.freeAimDistance), vel: ZERO, name: '' };
    r.shield = T.bubble;
    ctx.typing.start({
      distance: fallback.pos.distanceTo(r.pos),
      kind: 'tame',
      label: fallback.name,
      onDone: (quality, { reason, speed01 }) => {
        if (reason !== 'done' || !r.ready) {
          this.command('stingerBreak', { stinger: stinger.index, sting: r.ready });
          this.heldStinger = null;
          return;
        }
        this.showPower(speed01);
        this.aim.open({
          kind: 'tame',
          candidates: ctx.riders.filter((e) => e.team !== r.team && e.ready),
          fallback,
          power: speed01,
          onResolve: (target, timing, { clicked }) => {
            r.shield = false;
            this.heldStinger = null;
            const rival = target.team && target.team !== r.team ? target : null;
            const speed = lerp(SC.powerMin, SC.powerMax, speed01);
            const dir = leadDirection(stinger.pos, target.pos, target.vel ?? ZERO, speed, false);
            const q = clamp(catchQuality * quality * timing * angleFactor(r.forward, dir), 0, 1);
            scatterDirection(dir, (1 - q) * T.maxAimError * DEG);
            this.command('stingerThrow', { stinger: stinger.index, dir: arr(dir), speed, target: rival?.id ?? null, quality: q, clicked });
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
    if (r.stun > 0) return [{ key: 'stunned' }];
    if (this.roleChoice) return [{ key: 'roleChoice', vars: { seconds: Math.ceil(this.roleChoice.time) } }];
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
      if (this.heldStinger) lines.push({ key: 'tame' });
      else if (plan?.kind === 'catch') lines.push({ key: 'catchStinger' });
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

  /** Free flight: the way to the arena; on the LAN also how many have gathered there. */
  roamHints(r) {
    const { ctx } = this;
    const R = ctx.pitch.region.cfg.roam;
    const vars = { city: R.city, arena: R.arenaLabel };
    if (!ctx.remote) return [{ key: 'roam', vars }];
    const people = ctx.riders.filter((x) => x.owner !== null && x.owner !== undefined);
    const here = people.filter((x) => ctx.sim.arrived?.has(x.id)).length;
    const key = !ctx.pitch.inArena(r.pos) ? 'roam' : ctx.sim.gathered ? 'roamReady' : 'roamWait';
    return [{ key, vars }, { key: 'gathering', vars: { here, total: people.length } }];
  }

  get chargeLevel() {
    return this.charging ? clamp(this.charge, 0, 1) : 0;
  }
}
