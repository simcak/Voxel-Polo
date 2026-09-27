import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { DEG, clamp, lerp, rand, scatterDirection } from '../core/math.js';

// Ball actions shared by the player and the AI, so both play by the same rules.

const C = CONFIG.balls.comet;
const SC = CONFIG.stingerCatch;
const T = CONFIG.typing;
const AI = CONFIG.ai;
const SH = CONFIG.shove;
const hand = new THREE.Vector3();
const aim = new THREE.Vector3();
const tmp = new THREE.Vector3();
const rel = new THREE.Vector3();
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

/** The rival target to shoot at: the one their warden covers least (with a little randomness). */
export function bestShotHoop(ctx, team) {
  const wardens = ctx.riders.filter((r) => r.team !== team && r.role === 'warden' && r.ready);
  let best = null;
  let bestScore = -Infinity;
  for (const hoop of ctx.pitch.attackedHoops(team)) {
    const cover = wardens.reduce((m, w) => Math.min(m, w.pos.distanceTo(hoop.pos)), AI.coverRange);
    const score = cover + rand(0, AI.shotPick);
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

/** Who a swatter should throw a Stinger at: the ball carrier, then a hunting tracker, then anyone within `range`. */
export function pickStingerTarget(ctx, rider, range = AI.stingerRange) {
  const enemies = ctx.riders.filter((r) => r.team !== rider.team && r.ready && !r.untouchable);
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

// ── Stingers: catch, tame, throw ────────────────────────────────────────────

/** The Stinger a rider holds (caught, being tamed), or null. */
export function heldStinger(ctx, rider) {
  return ctx.stingers.find((s) => s.heldBy === rider) ?? null;
}

/** A Stinger `rider` could catch: free, not thrown by their own team, and in front of them. */
export function catchable(stinger, rider) {
  if (stinger.heldBy || (stinger.launched && stinger.launchTeam === rider.team)) return false;
  return rider.forward.angleTo(tmp.subVectors(stinger.pos, rider.pos)) <= SC.cone * DEG;
}

/**
 * Seconds until `stinger` reaches the catching distance of `rider` at the speed they close in
 * (0 when it is already there, Infinity when it is not coming closer).
 */
export function catchContactTime(stinger, rider) {
  rel.subVectors(rider.pos, stinger.pos);
  const d = rel.length();
  if (d <= SC.radius) return 0;
  const closing = tmp.subVectors(stinger.vel, rider.vel).dot(rel) / d;
  return closing > 0 ? (d - SC.radius) / closing : Infinity;
}

/** The catchable Stinger arriving soonest within the cue time, as { stinger, time }, or null. */
export function incomingStinger(ctx, rider) {
  let best = null;
  for (const s of ctx.stingers) {
    if (!catchable(s, rider) || s.pos.distanceTo(rider.pos) > SC.cueRange) continue;
    const time = catchContactTime(s, rider);
    if (time <= SC.cue && (!best || time < best.time)) best = { stinger: s, time };
  }
  return best;
}

/** A swatter with raised hands caught a Stinger: it stays in their hands until tamed and thrown, or it breaks free. */
export function catchStinger(ctx, rider, stinger) {
  const quality = rider.catchQuality();
  stinger.holdBy(rider);
  rider.caughtStinger();
  rider.stats.caught++;
  ctx.events.emit('stinger:catch', { rider, stinger, quality });
}

/**
 * How a thrown Stinger chases its rival (`kind`: clicked | picked | bot, see stingerCatch.homing): its turning
 * radius and whether it keeps its lock through a barrel roll, both from the throw quality (0..1).
 */
export function stingerHoming(kind, quality) {
  const H = SC.homing[kind];
  const q = clamp(quality, 0, 1);
  return { radius: lerp(H.radius[0], H.radius[1], q), grip: H.grip !== null && q >= H.grip };
}

/** Throws a held Stinger. With a `target` it chases that rival, turning at most `turn` degrees per second. */
export function throwStinger(ctx, rider, stinger, dir, speed, target = null, homing = null) {
  if (stinger.heldBy !== rider) return false;
  stinger.launch(dir, rider, speed, target, homing);
  rider.anim.throw = CONFIG.animation.throw;
  ctx.events.emit('stinger:throw', { rider, stinger, target });
  return true;
}

/** Taming failed: the Stinger breaks free and stings its holder. With `sting` false it just wriggles away. */
export function releaseStinger(ctx, rider, stinger, sting) {
  if (stinger.heldBy !== rider) return;
  stinger.heldBy = null;
  rider.shield = false;
  if (!sting) {
    stinger.vel.set(rand(-1, 1), rand(0, 1), rand(-1, 1)).normalize().multiplyScalar(SC.wriggle);
    return;
  }
  tmp.subVectors(rider.pos, stinger.pos).normalize();
  tmp.y = Math.max(tmp.y, CONFIG.balls.stinger.liftOnHit);
  rider.stunBy(tmp.normalize());
  rider.stats.stung++;
  stinger.bounceOff(rider);
  ctx.events.emit('stinger:break', { rider, stinger });
  ctx.events.emit('stung', { rider, by: null, stinger });
}

/** The rival a thrown Stinger will chase: the one closest to where the swatter aims. */
export function stingerTarget(ctx, rider, from, aimDir) {
  const enemies = ctx.riders.filter((r) => r.team !== rider.team && r.ready);
  return assistTarget(from, aimDir, enemies, SC.homing.cone);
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
