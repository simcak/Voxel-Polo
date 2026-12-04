import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { DEG, clamp, lerp, rand, scatterDirection } from '../core/math.js';
import { Missile } from '../entities/Missile.js';

// Ball actions shared by the player and the AI, so both play by the same rules.

const C = CONFIG.balls.comet;
const MS = CONFIG.missiles;
const T = CONFIG.typing;
const AI = CONFIG.ai;
const SH = CONFIG.shove;
const S = CONFIG.graphics.riderScale;
const hand = new THREE.Vector3();
const aim = new THREE.Vector3();
const tmp = new THREE.Vector3();
const ZERO = new THREE.Vector3();

/**
 * Direction that meets a moving target. `drag`: false for a straight shot (a missile),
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
  if (comet.holder !== rider || rider.frozen) return false;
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
  comet.blockTimer = CONFIG.rules.possession.lostHands;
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
    if (mate === rider || mate.team !== rider.team || !mate.canCatch || !mate.ready) continue;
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

/**
 * Where on the rival goal to shoot: the spot of `ai.shotSpots` their warden covers least, worth the most points
 * (with a little luck). Returns a point on the goal face.
 */
export function bestShotSpot(ctx, team, out = new THREE.Vector3()) {
  const { pitch } = ctx;
  const goal = pitch.rivalGoalOf(team);
  const wardens = ctx.riders.filter((r) => r.team !== team && r.role === 'warden' && r.ready);
  let bestScore = -Infinity;
  for (const [across, up] of AI.shotSpots) {
    pitch.goalSpot(goal, across, up, tmp);
    const cover = wardens.reduce((m, w) => Math.min(m, w.pos.distanceTo(tmp)), AI.coverRange);
    const points = pitch.zoneAt(pitch.faceOffset(goal, tmp.y, tmp.z))?.points ?? 0;
    const score = cover + points * AI.shotZoneWeight + rand(0, AI.shotPick);
    if (score > bestScore) {
      bestScore = score;
      out.copy(tmp);
    }
  }
  return out;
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

/** How square on the side of `target` a ram from `from` would hit: 0 from behind or head-on, 1 right from the side. */
export function hitSide(from, target) {
  tmp.subVectors(target.pos, from);
  const d = tmp.length();
  return d > 1e-3 ? Math.abs(tmp.dot(target.right)) / d : 0;
}

/** A rival close in front of `origin` along `dir`, the target of a ram (never a protected warden). */
export function shoveTarget(ctx, rider, origin, dir) {
  const rivals = ctx.riders.filter(
    (r) => r.team !== rider.team && r.ready && !r.untouchable && r.pos.distanceTo(rider.pos) < SH.range && !isProtectedWarden(ctx, r),
  );
  return assistTarget(origin, dir, rivals, SH.cone);
}

/** Rivals a missile from `rider` may be fired at: ready, not protected, within lock range. */
export function missileTargets(ctx, rider) {
  return ctx.riders.filter((r) => r.team !== rider.team && r.ready && r.protectedTime <= 0 && r.pos.distanceTo(rider.pos) < MS.lockRange);
}

/** Who a gunner should fire at: the ball carrier, then the nearest rival within `range`. */
export function pickMissileTarget(ctx, rider, range = AI.gunner.missileRange) {
  const enemies = missileTargets(ctx, rider);
  const carrier = enemies.find((r) => r.hasComet && r.pos.distanceTo(rider.pos) < range);
  if (carrier) return carrier;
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

// ── Gunners: beacons and missiles ───────────────────────────────────────────

/** Missiles can be fired and loaded right now: in open play (not during a foul or a penalty shot). */
export function armed(ctx) {
  return ctx.sim?.armed ?? false;
}

/** A gunner flew into a free beacon: it is his while he types its word. */
export function claimBeacon(ctx, rider, beacon) {
  beacon.claim(rider);
  rider.claiming = beacon;
  rider.shield = T.bubble;
  ctx.events.emit('beacon:claim', { rider, beacon });
}

/**
 * The word of a claimed beacon was typed (`success`, with a typing `quality` and `power`, 0..1) or missed: a missile
 * on the rails, or nothing. Either way the beacon is used up and comes back somewhere else later.
 */
export function loadMissile(ctx, rider, beacon, success, quality = 0, power = 0) {
  if (!beacon || beacon.claimedBy !== rider) return false;
  beacon.consume();
  rider.claiming = null;
  rider.shield = false;
  const loaded = success && rider.ammo.length < MS.max;
  if (loaded) {
    rider.ammo.push({ quality: clamp(quality, 0, 1), power: clamp(power, 0, 1) });
    rider.stats.loaded++;
  }
  ctx.events.emit('missile:load', { rider, beacon, success: loaded, quality });
  return loaded;
}

/**
 * How a missile chases its rival (`kind`: player | bot, see missiles.homing): its turning radius and whether it keeps
 * its lock through a barrel roll, both from the loading quality (0..1).
 */
export function missileHoming(kind, quality) {
  const H = MS.homing[kind];
  const q = clamp(quality, 0, 1);
  return { radius: lerp(H.radius[0], H.radius[1], q), grip: H.grip !== null && q >= H.grip };
}

/** Where the missile on rail `side` (0 left, 1 right) of `rider`'s scooter sits, in the world. */
export function railPosition(rider, side, out) {
  const [x, y, z] = CONFIG.scooter.rails[side];
  return out.copy(rider.pos).addScaledVector(rider.right, -x * S).addScaledVector(rider.up, y * S).addScaledVector(rider.forward, z * S);
}

/** Fires the next loaded missile of `rider` at `target` (`kind`: player | bot). */
export function fireMissile(ctx, rider, target, kind) {
  if (!armed(ctx) || !rider.ammo.length || !rider.controllable || rider.cooldowns.fire > 0 || !target || target.team === rider.team) return null;
  const { quality, power } = rider.ammo.pop();
  const side = rider.ammo.length % CONFIG.scooter.rails.length;
  railPosition(rider, side, hand);
  const speed = lerp(MS.speed[0], MS.speed[1], power);
  const dir = leadDirection(hand, target.pos, target.vel, speed, false);
  ctx.missileId = (ctx.missileId ?? 0) + 1;
  const missile = new Missile({ id: ctx.missileId, from: hand, dir, speed, shooter: rider, target, homing: missileHoming(kind, quality), power });
  ctx.missiles.push(missile);
  rider.cooldowns.fire = MS.cooldown;
  rider.stats.fired++;
  ctx.events.emit('missile:fire', { rider, target, missile });
  return missile;
}

/**
 * A missile hit `rider`: the Comet flies out of his hands (a word he types is lost), a ram is over, he loses speed at
 * once and stays slowed down. The blast throws him sideways and up, never forwards (a hit from behind must not help),
 * and half off the scooter; if he already hung off it, or carried the Comet (one hand free) into a strong missile, it
 * throws him off: he falls to the ground with it. `outcome` tells which: 'stagger' or 'down'; `wasLoading`: the hit
 * stopped him typing a beacon's word.
 */
export function missileHit(ctx, rider, missile) {
  const H = MS.hit;
  const hadComet = rider.hasComet;
  const wasLoading = !!rider.claiming;
  const down = !!rider.stagger || (hadComet && missile.power >= MS.knock.strongPower);
  tmp.subVectors(rider.pos, missile.pos);
  tmp.addScaledVector(rider.forward, -tmp.dot(rider.forward));
  if (tmp.lengthSq() < 1e-6) tmp.set(0, 1, 0);
  tmp.normalize();
  tmp.y = Math.max(tmp.y, H.lift);
  tmp.normalize();
  dropComet(ctx, rider);
  if (rider.claiming) loadMissile(ctx, rider, rider.claiming, false); // knocked out of the typing
  rider.endShove();
  rider.brakeBy(H.brake);
  rider.push(tmp, H.push);
  rider.slowBy(H.slow, H.slowTime);
  if (down) rider.knockOff();
  else rider.staggerBy(tmp);
  rider.stats.hit++;
  missile.shooter.stats.hits++;
  const outcome = down ? 'down' : 'stagger';
  ctx.events.emit('missile:hit', { rider, by: missile.shooter, pos: missile.pos.clone(), hadComet, outcome, wasLoading });
  ctx.events.emit('rider:spin', { rider, by: missile.shooter, cause: 'missile', hadComet, outcome, wasLoading });
}
