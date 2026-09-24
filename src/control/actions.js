import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { DEG, clamp, lerp, rand, scatterDirection } from '../core/math.js';

// Ball actions shared by the player and the AI, so both play by the same rules.

const C = CONFIG.balls.comet;
const S = CONFIG.balls.stinger;
const B = CONFIG.bat;
const T = CONFIG.typing;
const AI = CONFIG.ai;
const hand = new THREE.Vector3();
const aim = new THREE.Vector3();
const tmp = new THREE.Vector3();
const ZERO = new THREE.Vector3();

/** Direction that meets a moving target, optionally compensating for Comet gravity and drag. */
export function leadDirection(from, targetPos, targetVel, speed, ballistic, out = new THREE.Vector3()) {
  let t = from.distanceTo(targetPos) / speed;
  for (let i = 0; i < 3; i++) {
    aim.copy(targetPos).addScaledVector(targetVel, t);
    const effective = ballistic ? speed * Math.max(0.5, 1 - (C.drag * t) / 2) : speed;
    t = from.distanceTo(aim) / effective;
  }
  if (ballistic) aim.y += 0.5 * C.gravity * t * t;
  return out.subVectors(aim, from).normalize();
}

export function throwComet(ctx, rider, dir, speed) {
  const { comet } = ctx;
  if (comet.holder !== rider) return false;
  comet.release();
  rider.handPosition(comet.pos).addScaledVector(dir, 0.6);
  comet.vel.copy(dir).multiplyScalar(speed).addScaledVector(rider.vel, 0.3);
  comet.lastThrower = rider;
  comet.throwTime = ctx.time;
  comet.blockedRider = rider;
  comet.blockTimer = C.noCatchAfterThrow;
  ctx.events.emit('throw', { rider, speed });
  return true;
}

/** Quality-driven throw (typed pass, AI pass or shot): lead, arc, then scatter by (1 - quality). */
export function throwAt(ctx, rider, targetPos, targetVel, quality) {
  rider.handPosition(hand);
  const dist = hand.distanceTo(targetPos);
  const speed = clamp(lerp(C.throwMin, C.throwMax, dist / 55), C.throwMin, C.throwMax) * lerp(T.minPower, 1, quality);
  const dir = leadDirection(hand, targetPos, targetVel ?? ZERO, speed, true);
  scatterDirection(dir, (1 - quality) * T.maxAimError * DEG);
  return throwComet(ctx, rider, dir, speed);
}

/** Loose ball after a stun, tackle or failed typing. */
export function dropComet(ctx, rider) {
  const { comet } = ctx;
  if (comet.holder !== rider) return;
  comet.release();
  comet.vel.copy(rider.vel).multiplyScalar(0.5).add(tmp.set(rand(-3, 3), 3, rand(-3, 3)));
  comet.blockedRider = rider;
  comet.blockTimer = 0.8;
  ctx.events.emit('fumble', { rider });
}

export function nearestEnemyDistance(ctx, rider) {
  let best = Infinity;
  for (const r of ctx.riders) if (r.team !== rider.team) best = Math.min(best, r.pos.distanceTo(rider.pos));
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
    if (mate === rider || mate.team !== rider.team || !mate.canCatch || !mate.ready) continue;
    const d = mate.pos.distanceTo(rider.pos);
    if (d < 5 || d > AI.passRange) continue;
    const progress = (mate.pos.x - rider.pos.x) * attack;
    const openness = Math.min(15, nearestEnemyDistance(ctx, mate));
    const blocked = laneBlocked(ctx, rider.team, rider.pos, mate.pos) ? 25 : 0;
    const score = progress * 0.6 + openness * 1.5 - blocked - d * 0.15 - (mate.role === 'warden' ? 15 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

/** The rival hoop least covered by their warden. */
export function bestShotHoop(ctx, team) {
  const wardens = ctx.riders.filter((r) => r.team !== team && r.role === 'warden');
  let best = null;
  let bestScore = -Infinity;
  for (const hoop of ctx.pitch.attackedHoops(team)) {
    const cover = wardens.reduce((m, w) => Math.min(m, w.pos.distanceTo(hoop)), 40);
    const score = cover + rand(0, 4);
    if (score > bestScore) {
      bestScore = score;
      best = hoop;
    }
  }
  return best;
}

export function distanceToAttackedGoal(ctx, rider) {
  return rider.pos.distanceTo(ctx.pitch.attackedGoal(rider.team));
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

/** Who a swatter should aim a Stinger at: the ball carrier, then a hunting tracker, then anyone close. */
export function pickBatTarget(ctx, rider) {
  const enemies = ctx.riders.filter((r) => r.team !== rider.team && r.ready);
  const carrier = enemies.find((r) => r.hasComet);
  if (carrier) return carrier;
  if (ctx.glint.active) {
    const tracker = enemies.find((r) => r.role === 'tracker');
    if (tracker) return tracker;
  }
  let best = null;
  let bestD = 70;
  for (const r of enemies) {
    const d = r.pos.distanceTo(rider.pos);
    if (d < bestD) {
      bestD = d;
      best = r;
    }
  }
  return best;
}

/** Launch direction for a batted Stinger, with aim assist towards rivals near `aimDir`. */
export function batDirection(ctx, rider, from, aimDir, accuracy) {
  const enemies = ctx.riders.filter((r) => r.team !== rider.team && r.ready);
  const target = assistTarget(from, aimDir, enemies, B.assist);
  const dir = target ? leadDirection(from, target.pos, target.vel, S.launchSpeed, false) : aimDir.clone();
  return scatterDirection(dir, (1 - accuracy) * T.maxAimError * DEG);
}

/** Swatter swing: hits the nearest Stinger in reach (in front or beside the rider). */
export function swingBat(ctx, rider, aimDir, accuracy = 1) {
  if (rider.cooldowns.swing > 0 || !rider.ready) return null;
  rider.swing();
  let hit = null;
  let best = B.reach;
  for (const s of ctx.stingers) {
    if (s.launched && s.launchTeam === rider.team) continue;
    const d = s.pos.distanceTo(rider.pos);
    if (d > best) continue;
    if (tmp.subVectors(s.pos, rider.pos).normalize().dot(rider.forward) < -0.3) continue;
    best = d;
    hit = s;
  }
  ctx.events.emit('swing', { rider, hit: !!hit });
  if (!hit) return null;
  hit.launch(batDirection(ctx, rider, hit.pos, aimDir, accuracy), rider);
  ctx.events.emit('bat', { rider, stinger: hit });
  return hit;
}

export function tryGrabGlint(ctx, rider) {
  if (rider.role !== 'tracker' || rider.cooldowns.grab > 0 || !rider.ready) return false;
  rider.cooldowns.grab = 0.45;
  const caught = ctx.glint.tryGrab(rider);
  ctx.events.emit('grab', { rider, caught });
  if (caught) ctx.events.emit('glint:caught', { rider });
  return caught;
}
