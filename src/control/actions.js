import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { DEG, clamp, lerp, rand, scatterDirection } from '../core/math.js';

// Ball actions shared by the player and the AI, so both play by the same rules.

const C = CONFIG.balls.comet;
const S = CONFIG.balls.stinger;
const B = CONFIG.bat;
const T = CONFIG.typing;
const AI = CONFIG.ai;
const SH = CONFIG.shove;
const hand = new THREE.Vector3();
const aim = new THREE.Vector3();
const tmp = new THREE.Vector3();
const ZERO = new THREE.Vector3();

/**
 * Direction that meets a moving target. `drag`: false for a straight shot (a batted Stinger),
 * or the Comet's air drag to also compensate for its drop and slowing down.
 */
export function leadDirection(from, targetPos, targetVel, speed, drag, out = new THREE.Vector3()) {
  const ballistic = drag !== false;
  let t = from.distanceTo(targetPos) / speed;
  for (let i = 0; i < 3; i++) {
    aim.copy(targetPos).addScaledVector(targetVel, t);
    const effective = ballistic ? speed * Math.max(0.5, 1 - (drag * t) / 2) : speed;
    t = from.distanceTo(aim) / effective;
  }
  if (ballistic) aim.y += 0.5 * C.gravity * t * t;
  return out.subVectors(aim, from).normalize();
}

/** Releases the Comet from `rider`'s hand. `receiver`: the teammate a pass is meant for (it bends towards them). */
export function throwComet(ctx, rider, dir, speed, receiver = null) {
  const { comet } = ctx;
  if (comet.holder !== rider) return false;
  comet.release();
  comet.aimAt(receiver);
  rider.handPosition(comet.pos).addScaledVector(dir, 0.6);
  comet.vel.copy(dir).multiplyScalar(speed).addScaledVector(rider.vel, 0.3);
  comet.lastThrower = rider;
  comet.throwTime = ctx.time;
  comet.blockedRider = rider;
  comet.blockTimer = C.noCatchAfterThrow;
  comet.shotValid = ctx.pitch.canScoreFrom(rider.pos, rider.team); // from the crease a shot never counts
  rider.anim.throw = CONFIG.animation.throw;
  rider.charge01 = 0;
  ctx.events.emit('throw', { rider, speed });
  return true;
}

/**
 * Quality-driven throw (typed pass, AI pass or shot): lead, arc, then scatter by (1 - quality) × maxError degrees.
 * power01 (typing speed) scales how hard it is thrown. Typed throws use the small `typing.maxAimError`.
 */
export function throwAt(ctx, rider, targetPos, targetVel, quality, power01 = quality, receiver = null, maxError = AI.maxAimError) {
  rider.handPosition(hand);
  const dist = hand.distanceTo(targetPos);
  let speed = clamp(lerp(C.throwMin, C.throwMax, dist / 55), C.throwMin, C.throwMax) * lerp(T.minPower, 1, power01);
  // A receiver flying away needs a harder ball, or it never catches up.
  const away = targetVel ? Math.max(0, targetVel.dot(tmp.subVectors(targetPos, hand).normalize())) : 0;
  speed = Math.min(C.throwMax, Math.max(speed, away + C.chaseMargin));
  const dir = leadDirection(hand, targetPos, targetVel ?? ZERO, speed, receiver ? C.passDrag : C.drag);
  scatterDirection(dir, (1 - quality) * maxError * DEG);
  return throwComet(ctx, rider, dir, speed, receiver);
}

/** Loose ball after a hit, a knock, a fall or a failed typing. */
export function dropComet(ctx, rider) {
  const { comet } = ctx;
  if (comet.holder !== rider) return;
  comet.release();
  comet.vel.copy(rider.vel).multiplyScalar(0.5).add(tmp.set(rand(-3, 3), 3, rand(-3, 3)));
  comet.blockedRider = rider;
  comet.blockTimer = 0.8;
  comet.lastThrower = null;
  ctx.events.emit('fumble', { rider });
}

export function nearestEnemyDistance(ctx, rider) {
  let best = Infinity;
  for (const r of ctx.riders) if (r.team !== rider.team && r.ready) best = Math.min(best, r.pos.distanceTo(rider.pos));
  return best;
}

/** True when a rival sits close to the straight line between two points. */
function laneBlocked(ctx, team, from, to) {
  const line = new THREE.Line3(from, to);
  for (const r of ctx.riders) {
    if (r.team === team || !r.ready) continue;
    line.closestPointToPoint(r.pos, true, tmp);
    if (tmp.distanceTo(r.pos) < 3.5) return true;
  }
  return false;
}

/** Best teammate to pass to: open, ahead of the ball, within range. */
export function bestPassTarget(ctx, rider) {
  const attack = ctx.pitch.attackSign(rider.team);
  let best = null;
  let bestScore = -Infinity;
  for (const mate of ctx.riders) {
    if (mate === rider || mate.team !== rider.team || !mate.canCatch || !mate.ready || !ctx.pitch.inArena(mate.pos)) continue;
    const d = mate.pos.distanceTo(rider.pos);
    if (d < 5 || d > AI.passRange) continue;
    const progress = (mate.pos.x - rider.pos.x) * attack;
    const openness = Math.min(15, nearestEnemyDistance(ctx, mate));
    const blocked = laneBlocked(ctx, rider.team, rider.pos, mate.pos) ? 25 : 0;
    const range = ctx.pitch.frontDistance(mate.pos, ctx.pitch.otherTeam(mate.team));
    const scoring = ctx.pitch.canScoreFrom(mate.pos, mate.team) && range < CONFIG.rules.creaseDepth + AI.shotRange ? 12 : 0;
    const score = progress * 0.6 + openness * 1.5 + scoring - blocked - d * 0.15 - (mate.role === 'warden' ? 15 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

/** The rival hoop worth most per chance: least covered by their warden, bonus for points. */
export function bestShotHoop(ctx, team) {
  const wardens = ctx.riders.filter((r) => r.team !== team && r.role === 'warden' && r.ready);
  let best = null;
  let bestScore = -Infinity;
  for (const hoop of ctx.pitch.attackedHoops(team)) {
    const cover = wardens.reduce((m, w) => Math.min(m, w.pos.distanceTo(hoop.pos)), 40);
    const score = cover + hoop.points * 0.4 + rand(0, 4);
    if (score > bestScore) {
      bestScore = score;
      best = hoop;
    }
  }
  return best;
}

/** Picks the candidate closest to a ray, if it lies within `maxDeg` of it. */
export function assistTarget(origin, dir, candidates, maxDeg) {
  let best = null;
  let bestAngle = maxDeg * DEG;
  for (const c of candidates) {
    tmp.subVectors(c.pos, origin);
    if (tmp.lengthSq() < 1) continue;
    const angle = tmp.angleTo(dir);
    if (angle < bestAngle) {
      bestAngle = angle;
      best = c;
    }
  }
  return best;
}

/** A warden in his own crease: ramming him is a foul. */
export function isProtectedWarden(ctx, rider) {
  return rider.role === 'warden' && ctx.pitch.inCrease(rider.pos, rider.team);
}

/** A rival close in front of `origin` along `dir`, the target of a ram (never a protected warden). */
export function shoveTarget(ctx, rider, origin, dir) {
  const rivals = ctx.riders.filter(
    (r) => r.team !== rider.team && r.ready && !r.untouchable && r.pos.distanceTo(rider.pos) < SH.range && !isProtectedWarden(ctx, r),
  );
  return assistTarget(origin, dir, rivals, SH.cone);
}

/** Who a swatter should aim a Stinger at: the ball carrier, then a hunting tracker, then anyone within `range`. */
export function pickBatTarget(ctx, rider, range = 70) {
  const enemies = ctx.riders.filter((r) => r.team !== rider.team && r.ready && !r.untouchable && ctx.pitch.inArena(r.pos));
  const carrier = enemies.find((r) => r.hasComet);
  if (carrier) return carrier;
  if (ctx.glint.active) {
    const tracker = enemies.find((r) => r.role === 'tracker');
    if (tracker) return tracker;
  }
  let best = null;
  let bestD = range;
  for (const r of enemies) {
    const d = r.pos.distanceTo(rider.pos);
    if (d < bestD) {
      bestD = d;
      best = r;
    }
  }
  return best;
}

/** The rival a batted Stinger will chase: the one closest to where the swatter aims. */
export function batTarget(ctx, rider, from, aimDir) {
  const enemies = ctx.riders.filter((r) => r.team !== rider.team && r.ready && ctx.pitch.inArena(r.pos));
  return assistTarget(from, aimDir, enemies, B.homing.cone);
}

/** Launch direction for a batted Stinger: towards the target (or down the aim), scattered by (1 - accuracy). */
export function batDirection(from, target, aimDir, accuracy, speed = S.launchSpeed) {
  const dir = target ? leadDirection(from, target.pos, target.vel, speed, false) : aimDir.clone().normalize();
  return scatterDirection(dir, (1 - accuracy) * AI.maxAimError * DEG);
}

/**
 * Swatter swing: hits the nearest Stinger in reach (in front or beside the rider). A hit Stinger
 * chases the rival closest to the aim for a while (a barrel roll or a sharp turn shakes it off).
 */
export function swingBat(ctx, rider, aimDir, accuracy = 1) {
  if (rider.cooldowns.swing > 0 || !rider.controllable) return null;
  rider.swing();
  let hit = null;
  let best = B.reach;
  for (const s of ctx.stingers) {
    if (s.lockedBy || (s.launched && s.launchTeam === rider.team)) continue;
    const d = s.pos.distanceTo(rider.pos);
    if (d > best) continue;
    if (tmp.subVectors(s.pos, rider.pos).normalize().dot(rider.forward) < -0.3) continue;
    best = d;
    hit = s;
  }
  ctx.events.emit('swing', { rider, hit: !!hit });
  if (!hit) return null;
  const target = batTarget(ctx, rider, hit.pos, aimDir);
  hit.launch(batDirection(hit.pos, target, aimDir, accuracy), rider, S.launchSpeed, target, B.homing.swingTurn);
  ctx.events.emit('bat', { rider, stinger: hit });
  return hit;
}

/** The tracker holding the Glint typed the code (or failed): end the match or let it escape. */
export function sealGlint(ctx, rider, success) {
  const g = ctx.glint;
  if (g.heldBy !== rider) return;
  rider.shield = false;
  if (success) {
    g.seal();
    ctx.events.emit('glint:caught', { rider });
  } else {
    g.escape();
    ctx.events.emit('glint:escaped', { rider });
  }
}
