import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { clamp, rand, randIn } from '../core/math.js';
import { armed, bestPassTarget, bestShotSpot, hitSide, isProtectedWarden, nearestEnemyDistance, pickMissileTarget } from './actions.js';

// One decision function per role. Each returns a goal for the steering layer:
// { point, speed: 'hover' | 'cruise' | 'max' | 'boost', arrive?, face?, action? }
// face: a point to keep looking at while sliding into position (wardens hovering in front of their goal).
// Actions: { type: 'throw', pos, vel, quality } | { type: 'shove', target } | { type: 'reach', target }
//          | { type: 'trick', key } | { type: 'fire', target }

const AI = CONFIG.ai;
const AW = AI.warden;
const AG = AI.gunner;
const SH = CONFIG.shove;
const RE = CONFIG.reach;
const RULES = CONFIG.rules;
const MS = CONFIG.missiles;
const ZERO = new THREE.Vector3();
const tmp = new THREE.Vector3();

const predict = (body, seconds) => body.pos.clone().addScaledVector(body.vel, seconds);
const facing = (r, point) => r.forward.dot(tmp.subVectors(point, r.pos).normalize());

/** Position of `rider` in a ranking of teammates matching `filter`, sorted by `metric` (0 = best). */
function rank(ctx, rider, filter, metric) {
  const mine = metric(rider);
  let better = 0;
  for (const r of ctx.riders) if (r !== rider && r.team === rider.team && r.ready && filter(r) && metric(r) < mine) better++;
  return better;
}

/** Spreads riders of the same role across the width of the pitch. */
function lane(ctx, rider) {
  const same = ctx.riders.filter((r) => r.team === rider.team && r.role === rider.role);
  const i = same.indexOf(rider);
  return (i - (same.length - 1) / 2) * AI.supportSpread * ctx.pitch.scale;
}

/** Keeps a spot to fly to on the pitch, above the ground and out in front of both goals. */
function keepInside(ctx, point) {
  const { pitch } = ctx;
  pitch.clampInside(point, AI.flightArea);
  const limit = pitch.goalX - AI.targetGap;
  point.x = clamp(point.x, -limit, limit);
  point.y = clamp(point.y, AI.flightBand[0], AI.flightBand[1] * pitch.heightScale);
  return point;
}

function support(ctx, rider, anchor) {
  const attack = ctx.pitch.attackSign(rider.team);
  const point = anchor.pos.clone().add(tmp.set(attack * AI.supportAhead, AI.supportRise, lane(ctx, rider)));
  return { point: keepInside(ctx, point), speed: 'max', arrive: AI.supportArrive };
}

function mark(ctx, rider, carrier) {
  const home = ctx.pitch.ownGoal(rider.team);
  const point = carrier.pos.clone().lerp(home, AI.mark.depth);
  point.z += lane(ctx, rider) * AI.mark.spread;
  return { point: keepInside(ctx, point), speed: 'max', arrive: AI.mark.arrive };
}

/**
 * Goes after a rival carrier from the side: a hit from behind only pushes him on. Flies to a spot beside him and
 * keeps it while the Comet is tucked in tight after his catch, then barges into him shoulder first.
 */
function press(ctx, r, carrier, level) {
  const beside = carrier.pos.distanceTo(r.pos) < SH.range && hitSide(r.pos, carrier) >= AI.ramSide;
  if (beside && !ctx.comet.secure) {
    return { point: predict(carrier, SH.time), speed: 'boost', arrive: 0, action: shoveAction(ctx, r, carrier, level, -1) };
  }
  const side = Math.sign(tmp.subVectors(r.pos, carrier.pos).dot(carrier.right)) || 1; // the side of him we are on already
  const point = predict(carrier, SH.time).addScaledVector(carrier.right, side * AI.flankOffset);
  return { point: keepInside(ctx, point), speed: 'boost', arrive: 0 };
}

/** A ram at `target` (when facing it at least `minFacing`), unless it would be a foul on a protected warden. */
function shoveAction(ctx, r, target, level, minFacing = AI.ramFacing) {
  const d = target.pos.distanceTo(r.pos);
  if (d > SH.range * AI.ramReach || facing(r, target.pos) < minFacing || Math.random() > level.shoveChance) return null;
  if (isProtectedWarden(ctx, target)) return null;
  return { type: 'shove', target };
}

function striker(ctx, r, memory, level) {
  const { comet, pitch } = ctx;
  if (r.hasComet) {
    const goal = pitch.attackedGoal(r.team);
    const range = pitch.frontDistance(r.pos, pitch.otherTeam(r.team));
    if (pitch.canScoreFrom(r.pos, r.team) && range < RULES.creaseDepth + AI.shotRange && facing(r, goal) > AI.shotFacing) {
      return {
        point: goal.clone(), speed: 'max', arrive: 0,
        action: { type: 'throw', pos: bestShotSpot(ctx, r.team), vel: ZERO, quality: randIn(level.shotQuality) },
      };
    }
    if (nearestEnemyDistance(ctx, r) < AI.pressureRadius || memory.holdTime > AI.maxHoldTime) {
      const mate = bestPassTarget(ctx, r);
      if (mate) {
        return {
          point: goal.clone(), speed: 'max', arrive: 0,
          action: { type: 'throw', pos: mate.pos, vel: mate.vel, quality: randIn(level.passQuality), receiver: mate },
        };
      }
    }
    // Carry it to a shooting spot just outside the crease.
    const attack = pitch.attackSign(r.team);
    const C = AI.carry;
    const point = new THREE.Vector3(goal.x - attack * (RULES.creaseDepth + AI.shotSpot), goal.y + C.lift, clamp(lane(ctx, r) * C.spread, -C.width, C.width));
    return { point, speed: nearestEnemyDistance(ctx, r) > C.boostClear ? 'boost' : 'max', arrive: 0 };
  }

  const carrier = comet.holder;
  const isStriker = (x) => x.role === 'striker';
  if (carrier && carrier.team === r.team) return support(ctx, r, carrier);
  const protectedWarden = carrier && (carrier.untouchable || (carrier.role === 'warden' && pitch.frontDistance(carrier.pos, carrier.team) < RULES.creaseDepth + AI.wardenSpace));
  if (carrier && !protectedWarden) {
    if (rank(ctx, r, isStriker, (x) => x.pos.distanceTo(carrier.pos)) < AI.pressers) return press(ctx, r, carrier, level);
    return mark(ctx, r, carrier);
  }
  if (carrier) return mark(ctx, r, carrier); // never ram a warden in his own zone
  // Loose Comet: the closest striker chases it, the second one too if it is near.
  const d = comet.pos.distanceTo(r.pos);
  const place = rank(ctx, r, isStriker, (x) => x.pos.distanceTo(comet.pos));
  if (!comet.dead && (place === 0 || (place === 1 && d < AI.secondChaser))) {
    const reach = d < r.roleCfg.catchRadius * RE.cometMultiplier && d > r.roleCfg.catchRadius;
    const lead = clamp(d / AI.chaseLead.speed, 0, AI.chaseLead.max);
    return { point: predict(comet, lead), speed: 'boost', arrive: 0, action: reach ? { type: 'reach', target: comet.pos } : null };
  }
  return support(ctx, r, comet);
}

/**
 * Hovers a few metres in front of the goal, sliding along it with the Comet, and throws himself at shots on the way.
 * With the Comet: a quick pass to the most open teammate.
 */
function warden(ctx, r, memory, level) {
  const { comet, pitch } = ctx;
  const goal = pitch.goalOf(r.team);
  const home = goal.pos;
  const inward = -pitch.defendSide(r.team);
  const guardSpot = new THREE.Vector3(home.x + inward * AW.line, home.y, home.z);

  if (r.hasComet) {
    if (memory.holdTime > AW.holdTime) {
      const mate = bestPassTarget(ctx, r);
      if (mate) {
        return {
          point: guardSpot, speed: 'cruise', arrive: AI.arrive,
          action: { type: 'throw', pos: mate.pos, vel: mate.vel, quality: randIn(level.passQuality), receiver: mate },
        };
      }
      return { point: new THREE.Vector3(home.x + inward * AW.clearOut[0], AW.clearOut[1] * pitch.heightScale, 0), speed: 'max', arrive: 0 };
    }
    return { point: guardSpot, speed: 'cruise', arrive: AI.arrive, face: new THREE.Vector3(0, home.y, 0) };
  }

  if (!comet.holder && !comet.dead) {
    const d = comet.pos.distanceTo(r.pos);
    if (d < r.roleCfg.catchRadius * RE.cometMultiplier && d > r.roleCfg.catchRadius) {
      return { point: comet.pos.clone(), speed: 'max', arrive: 0, action: { type: 'reach', target: comet.pos } };
    }
    // Shot on the way: meet it where it crosses the goal plane, diving if it is wide.
    const vx = comet.vel.x;
    if (vx * inward < -AW.shotSpeed) {
      const t = (home.x + inward * AW.shotPlane - comet.pos.x) / vx;
      if (t > 0 && t < AW.shotTime) {
        const cross = predict(comet, t);
        cross.y -= 0.5 * CONFIG.balls.comet.gravity * t * t;
        // He reads every shot a little wrong (once per shot, by the level's saveError).
        if (memory.read?.shot !== comet.throwTime) memory.read = { shot: comet.throwTime, z: rand(-1, 1) * level.saveError, y: rand(-1, 1) * level.saveError };
        cross.z += memory.read.z;
        cross.y += memory.read.y;
        if (Math.abs(cross.z - home.z) < goal.halfWidth + AI.coverMargin && Math.abs(cross.y - home.y) < goal.halfHeight + AI.coverMargin) {
          const off = tmp.subVectors(cross, r.pos);
          const lateral = off.dot(r.right);
          const V = AW.dive;
          const within = (x, [lo, hi]) => Math.abs(x) > lo && Math.abs(x) < hi;
          let action = null;
          if (t < V.time && within(lateral, V.side)) action = { type: 'trick', key: lateral > 0 ? 'rollRight' : 'rollLeft' };
          else if (t < V.time && within(off.y, V.rise)) action = { type: 'trick', key: off.y > 0 ? 'backflip' : 'corkscrew' };
          return { point: cross, speed: 'boost', arrive: 0, action, face: comet.pos.clone() };
        }
      }
    }
    if (comet.pos.distanceTo(home) < AW.chase) return { point: predict(comet, AW.chaseLead), speed: 'max', arrive: 0 };
  }

  // Stay between the Comet and the goal, sliding along it.
  const ball = comet.pos;
  const across = goal.halfWidth - AW.margin;
  const up = goal.halfHeight - AW.margin;
  guardSpot.y = clamp(ball.y, home.y - up, home.y + up);
  guardSpot.z = clamp(home.z + (ball.z - home.z) * AW.follow, home.z - across, home.z + across);
  return { point: guardSpot, speed: 'max', arrive: AI.arrive, face: ball.clone() };
}

/**
 * Races to a free beacon while there is room on the rails (unless a rival gunner is clearly closer), fires at the
 * carrier (then the nearest rival) when lined up, and otherwise escorts the play.
 */
function gunner(ctx, r, memory, level) {
  const { comet } = ctx;
  if (r.claiming) return { point: r.claiming.pos.clone(), speed: 'cruise', arrive: AG.hold };

  if (r.ammo.length < MS.max && armed(ctx)) {
    const rivals = ctx.riders.filter((x) => x.team !== r.team && x.roleCfg.missiles && x.ready);
    let beacon = null;
    let best = Infinity;
    for (const b of ctx.beacons) {
      if (!b.free) continue;
      const d = b.pos.distanceTo(r.pos);
      if (rivals.some((x) => x.pos.distanceTo(b.pos) + AG.beaconMargin < d)) continue;
      if (d < best) {
        best = d;
        beacon = b;
      }
    }
    if (beacon && (!r.ammo.length || !pickMissileTarget(ctx, r))) return { point: beacon.pos.clone(), speed: 'boost', arrive: 0 };
  }

  const target = r.ammo.length ? pickMissileTarget(ctx, r) : null;
  if (target) {
    const lined = facing(r, target.pos) > AG.fireFacing && Math.random() < level.fireChance;
    const point = target.pos.clone().addScaledVector(tmp.subVectors(r.pos, target.pos).normalize(), AG.standoff);
    return { point: keepInside(ctx, point), speed: 'max', arrive: 0, action: lined ? { type: 'fire', target } : null };
  }

  // Escort: shadow the play over the Comet (or our carrier), or ram a rival carrier who comes close.
  const carrier = comet.holder;
  if (carrier && carrier.team !== r.team && carrier.pos.distanceTo(r.pos) < SH.range) {
    return { point: predict(carrier, SH.time), speed: 'boost', arrive: 0, action: shoveAction(ctx, r, carrier, level) };
  }
  const anchor = carrier?.team === r.team ? carrier : comet;
  const point = anchor.pos.clone().add(tmp.set(0, AG.escortRise, lane(ctx, r) * AG.escortSpread));
  return { point: keepInside(ctx, point), speed: 'max', arrive: AI.supportArrive };
}

export const BRAINS = { striker, warden, gunner };
