import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { DEG, clamp, lerp, rand, scatterDirection } from '../core/math.js';
import {
  assistTarget, bestPassTarget, bestShotHoop, distanceToAttackedGoal, dropComet, leadDirection,
  pickBatTarget, swingBat, throwAt, throwComet, tryGrabGlint,
} from './actions.js';

const K = CONFIG.controls;
const C = CONFIG.balls.comet;
const S = CONFIG.balls.stinger;
const T = CONFIG.typing;
const AI = CONFIG.ai;
const ZERO = new THREE.Vector3();
const hand = new THREE.Vector3();
const aimDir = new THREE.Vector3();
const aimPoint = new THREE.Vector3();

/** Turns keyboard + mouse into the player's rider intent and role actions. */
export class PlayerController {
  constructor(ctx) {
    this.ctx = ctx;
    this.charge = 0;
    this.charging = false;
    this.lockedStinger = null;
    ctx.events.on('typing:cancel', () => this.releaseLockedStinger());
  }

  reset() {
    this.charge = 0;
    this.charging = false;
    this.lockedStinger = null;
  }

  update(realDt) {
    const { input, player: r, typing, settings } = this.ctx;
    const mouse = input.takeMouseDelta();
    const i = r.intent;
    if (typing.active || !r.ready) {
      i.yaw = i.pitch = i.throttle = i.strafe = i.lift = 0;
      i.boost = false;
      return;
    }

    // Steering: locked mouse = direct look; unlocked = cursor works as a joystick.
    const invert = settings.invertY ? -1 : 1;
    const sens = settings.mouseSensitivity * DEG;
    let yaw = -mouse.dx * sens;
    let pitch = -mouse.dy * sens * invert;
    if (input.joystickActive) {
      const dz = K.joystickDeadzone;
      const jx = Math.sign(input.mouse.x) * Math.max(0, Math.abs(input.mouse.x) - dz) / (1 - dz);
      const jy = Math.sign(input.mouse.y) * Math.max(0, Math.abs(input.mouse.y) - dz) / (1 - dz);
      yaw -= jx * K.joystickRate * DEG * realDt;
      pitch -= jy * K.joystickRate * DEG * realDt * invert;
    }
    yaw += input.axis('turnRight', 'turnLeft') * K.keyTurnRate * DEG * realDt;
    pitch += input.axis('pitchDown', 'pitchUp') * K.keyTurnRate * DEG * realDt;
    i.yaw = yaw;
    i.pitch = pitch;
    i.throttle = input.axis('back', 'forward');
    i.strafe = input.axis('left', 'right');
    i.lift = input.axis('down', 'up');
    i.boost = input.isDown('boost');

    for (const key of Object.keys(CONFIG.tricks.list)) {
      if (input.wasPressed(key)) this.ctx.tricks.start(r, key);
    }

    const primaryDown = input.mouseDown(0) || input.isDown('action');
    const primaryPressed = input.mousePressed(0) || input.wasPressed('action');
    const typePressed = input.mousePressed(2) || input.wasPressed('typePass');
    if (r.canCatch) this.handleComet(realDt, primaryDown, typePressed);
    else if (r.role === 'swatter') this.handleBat(primaryPressed, typePressed);
    else if (r.role === 'tracker' && primaryPressed) tryGrabGlint(this.ctx, r);
  }

  // ── Comet handling (striker, warden) ─────────────────────────────────────
  handleComet(realDt, down, typePressed) {
    const r = this.ctx.player;
    if (!r.hasComet) {
      this.charging = false;
      this.charge = 0;
      return;
    }
    if (typePressed && !this.charging) {
      this.startTypedThrow();
      return;
    }
    if (down) {
      this.charging = true;
      this.charge = Math.min(1, this.charge + realDt / C.chargeTime);
      return;
    }
    if (this.charging) {
      this.aimedThrow();
      this.charging = false;
      this.charge = 0;
    }
  }

  aimedThrow() {
    const { ctx } = this;
    const r = ctx.player;
    const cam = ctx.camera;
    cam.getWorldDirection(aimDir);
    const speed = lerp(C.throwMin, C.throwMax, this.charge);
    const mates = ctx.riders.filter((m) => m !== r && m.team === r.team && m.canCatch && m.ready);
    const hoops = ctx.pitch.attackedHoops(r.team).map((pos) => ({ pos, vel: ZERO }));
    const target = assistTarget(cam.position, aimDir, [...mates, ...hoops], K.aimAssist);
    r.handPosition(hand);
    let dir;
    if (target) {
      dir = leadDirection(hand, target.pos, target.vel, speed, true);
    } else {
      // Free aim: aim at a point 35 m down the crosshair, lifted to cancel the Comet's drop.
      const t = 35 / speed;
      aimPoint.copy(cam.position).addScaledVector(aimDir, 35).y += 0.5 * C.gravity * t * t;
      dir = aimPoint.sub(hand).normalize();
    }
    throwComet(ctx, r, dir, speed);
  }

  /** What T would do right now: a shot when close to the rival hoops, otherwise a pass. */
  typedThrowPlan() {
    const { ctx } = this;
    const r = ctx.player;
    const mate = bestPassTarget(ctx, r);
    if (!mate || distanceToAttackedGoal(ctx, r) < AI.shootRange * 1.15) {
      return { kind: 'shot', target: { pos: bestShotHoop(ctx, r.team), vel: ZERO }, label: 'HOOP' };
    }
    return { kind: 'pass', target: mate, label: mate.name };
  }

  startTypedThrow() {
    const { ctx } = this;
    const r = ctx.player;
    const plan = this.typedThrowPlan();
    ctx.typing.start({
      distance: plan.target.pos.distanceTo(r.pos),
      kind: plan.kind,
      label: plan.label,
      onDone: (quality, timedOut) => {
        if (!r.hasComet || !r.ready) return;
        if (timedOut) {
          dropComet(ctx, r);
          return;
        }
        r.stats.typed++;
        r.stats.typedQuality += quality;
        throwAt(ctx, r, plan.target.pos, plan.target.vel, quality);
      },
    });
  }

  // ── Bat (swatter) ────────────────────────────────────────────────────────
  stingerInReach(radius) {
    const r = this.ctx.player;
    let best = null;
    let bestD = radius;
    for (const s of this.ctx.stingers) {
      if (s.launched && s.launchTeam === r.team) continue;
      const d = s.pos.distanceTo(r.pos);
      if (d < bestD) {
        bestD = d;
        best = s;
      }
    }
    return best;
  }

  handleBat(swingPressed, typePressed) {
    const { ctx } = this;
    const r = ctx.player;
    if (swingPressed) {
      swingBat(ctx, r, ctx.camera.getWorldDirection(aimDir), 1);
      return;
    }
    if (!typePressed) return;
    const stinger = this.stingerInReach(T.swatLockRadius);
    const target = pickBatTarget(ctx, r);
    if (!stinger || !target) return;
    stinger.lockTo(r);
    this.lockedStinger = stinger;
    ctx.typing.start({
      distance: target.pos.distanceTo(r.pos),
      kind: 'swat',
      label: target.name,
      onDone: (quality, timedOut) => {
        this.lockedStinger = null;
        if (stinger.lockedBy !== r) return;
        stinger.lockedBy = null;
        if (timedOut) {
          stinger.vel.set(rand(-8, 8), rand(-2, 6), rand(-8, 8));
          return;
        }
        r.swing();
        const dir = leadDirection(stinger.pos, target.pos, target.vel, S.launchSpeed, false);
        stinger.launch(scatterDirection(dir, (1 - quality) * T.maxAimError * DEG), r);
        ctx.events.emit('bat', { rider: r, stinger });
        r.stats.typed++;
        r.stats.typedQuality += quality;
      },
    });
  }

  releaseLockedStinger() {
    if (this.lockedStinger?.lockedBy === this.ctx.player) this.lockedStinger.lockedBy = null;
    this.lockedStinger = null;
  }

  // ── Context hints for the HUD: keys into CONFIG.ui.hints plus template values ──
  hints() {
    const { ctx } = this;
    const r = ctx.player;
    if (!r.ready) return [{ key: 'stunned' }];
    if (r.canCatch) {
      if (r.hasComet) {
        const plan = this.typedThrowPlan();
        return [{ key: 'throw' }, plan.kind === 'shot' ? { key: 'typeShot' } : { key: 'typePass', vars: { name: plan.label } }];
      }
      const holder = ctx.comet.holder;
      if (holder && holder.team !== r.team) return [{ key: 'steal' }];
      return [{ key: holder ? 'getOpen' : 'catch' }];
    }
    if (r.role === 'swatter') {
      return this.stingerInReach(T.swatLockRadius) ? [{ key: 'swing' }, { key: 'typeSwat' }] : [{ key: 'findStinger' }];
    }
    if (r.role === 'tracker') {
      const g = ctx.glint;
      if (!g.active) return [{ key: 'glintWait' }];
      if (!g.visible) return [{ key: 'glintHidden' }];
      const d = g.pos.distanceTo(r.pos);
      if (d < CONFIG.balls.glint.grabRadius * 2.2) return [{ key: 'grab' }];
      return [{ key: 'glintChase', vars: { distance: Math.round(d) } }];
    }
    return [];
  }

  get chargeLevel() {
    return this.charging ? clamp(this.charge, 0, 1) : 0;
  }
}
