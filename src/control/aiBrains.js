import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { clamp, randIn } from '../core/math.js';
import { bestPassTarget, bestShotHoop, heldStinger, hitSide, isProtectedWarden, nearestEnemyDistance, pickStingerTarget } from './actions.js';

// One decision function per role. Each returns a goal for the steering layer:
// { point, speed: 'hover' | 'cruise' | 'max' | 'boost', arrive?, face?, action? }
// face: a point to keep looking at while sliding into position (wardens hovering in front of their targets).
// Actions: { type: 'throw', pos, vel, quality } | { type: 'shove', target } | { type: 'reach', target }
//          | { type: 'trick', key }

const AI = CONFIG.ai;
const SH = CONFIG.shove;
const RE = CONFIG.reach;
const RULES = CONFIG.rules;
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

/** Keeps a spot to fly to on the pitch, above the ground and out in front of both sets of targets. */
function keepInside(ctx, point) {
  const { pitch } = ctx;
  pitch.clampInside(point, 0.88);
  const limit = pitch.hoopX - AI.targetGap;
  point.x = clamp(point.x, -limit, limit);
  point.y = clamp(point.y, 5, 34 * pitch.heightScale);
  return point;
}

function support(ctx, rider, anchor) {
  const attack = ctx.pitch.attackSign(rider.team);
  const point = anchor.pos.clone().add(tmp.set(attack * AI.supportAhead, 2, lane(ctx, rider)));
  return { point: keepInside(ctx, point), speed: 'max', arrive: 4 };
}

function mark(ctx, rider, carrier) {
  const home = ctx.pitch.ownGoal(rider.team);
  const point = carrier.pos.clone().lerp(home, 0.35);
  point.z += lane(ctx, rider) * 0.6;
  return { point: keepInside(ctx, point), speed: 'max', arrive: 3 };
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
  if (d > SH.range * 0.8 || facing(r, target.pos) < minFacing || Math.random() > level.shoveChance) return null;
  if (isProtectedWarden(ctx, target)) return null;
  return { type: 'shove', target };
}

function striker(ctx, r, memory, level) {
  const { comet, pitch } = ctx;
  if (r.hasComet) {
    const goal = pitch.attackedGoal(r.team);
    const range = pitch.frontDistance(r.pos, pitch.otherTeam(r.team));
    if (pitch.canScoreFrom(r.pos, r.team) && range < RULES.creaseDepth + AI.shotRange && facing(r, goal) > 0.35) {
      return {
        point: goal.clone(), speed: 'max', arrive: 0,
        action: { type: 'throw', pos: bestShotHoop(ctx, r.team).pos, vel: ZERO, quality: randIn(level.shotQuality) },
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
    const point = new THREE.Vector3(goal.x - attack * (RULES.creaseDepth + AI.shotSpot), goal.y + 1, clamp(lane(ctx, r) * 0.6, -10, 10));
    return { point, speed: nearestEnemyDistance(ctx, r) > 12 ? 'boost' : 'max', arrive: 0 };
  }

  const carrier = comet.holder;
  const isStriker = (x) => x.role === 'striker';
  if (carrier && carrier.team === r.team) return support(ctx, r, carrier);
  const protectedWarden = carrier && (carrier.untouchable || (carrier.role === 'warden' && pitch.frontDistance(carrier.pos, carrier.team) < RULES.creaseDepth + 6));
  if (carrier && !protectedWarden) {
    if (rank(ctx, r, isStriker, (x) => x.pos.distanceTo(carrier.pos)) < AI.pressers) return press(ctx, r, carrier, level);
    return mark(ctx, r, carrier);
  }
  if (carrier) return mark(ctx, r, carrier); // never ram a warden in his own zone
  // Loose Comet: the closest striker chases it, the second one too if it is near.
  const d = comet.pos.distanceTo(r.pos);
  const place = rank(ctx, r, isStriker, (x) => x.pos.distanceTo(comet.pos));
  if (!comet.dead && (place === 0 || (place === 1 && d < 25))) {
    const reach = d < r.roleCfg.catchRadius * RE.cometMultiplier && d > r.roleCfg.catchRadius;
    return { point: predict(comet, clamp(d / 30, 0, 0.8)), speed: 'boost', arrive: 0, action: reach ? { type: 'reach', target: comet.pos } : null };
  }
  return support(ctx, r, comet);
}

function warden(ctx, r, memory, level) {
  const { comet, pitch } = ctx;
  const home = pitch.ownGoal(r.team);
  const inward = -pitch.defendSide(r.team);
  const guardSpot = new THREE.Vector3(home.x + inward * AI.wardenLine, home.y, 0);

  if (r.hasComet) {
    if (memory.holdTime > AI.wardenHoldTime) {
      const mate = bestPassTarget(ctx, r);
      if (mate) {
        return {
          point: guardSpot, speed: 'cruise', arrive: 3,
          action: { type: 'throw', pos: mate.pos, vel: mate.vel, quality: randIn(level.passQuality), receiver: mate },
        };
      }
      return { point: new THREE.Vector3(home.x + inward * 35, 16, 0), speed: 'max', arrive: 0 };
    }
    return { point: guardSpot, speed: 'cruise', arrive: 3, face: new THREE.Vector3(0, home.y, 0) };
  }

  if (!comet.holder && !comet.dead) {
    const d = comet.pos.distanceTo(r.pos);
    if (d < r.roleCfg.catchRadius * RE.cometMultiplier && d > r.roleCfg.catchRadius) {
      return { point: comet.pos.clone(), speed: 'max', arrive: 0, action: { type: 'reach', target: comet.pos } };
    }
    // Shot on the way: meet it where it crosses the target line, diving if it is wide.
    const vx = comet.vel.x;
    if (vx * inward < -4) {
      const t = (home.x + inward * 1.5 - comet.pos.x) / vx;
      if (t > 0 && t < 2.5) {
        const cross = predict(comet, t);
        cross.y -= 0.5 * CONFIG.balls.comet.gravity * t * t;
        const span = pitch.hoopSpan;
        if (Math.abs(cross.z) < span.maxZ + AI.coverMargin && cross.y < span.maxY + AI.coverMargin) {
          const off = tmp.subVectors(cross, r.pos);
          const lateral = off.dot(r.right);
          let action = null;
          if (t < 0.8 && Math.abs(lateral) > 2.5 && Math.abs(lateral) < 9) action = { type: 'trick', key: lateral > 0 ? 'rollRight' : 'rollLeft' };
          else if (t < 0.8 && Math.abs(off.y) > 3 && Math.abs(off.y) < 9) action = { type: 'trick', key: off.y > 0 ? 'backflip' : 'corkscrew' };
          return { point: cross, speed: 'boost', arrive: 0, action };
        }
      }
    }
    if (comet.pos.distanceTo(home) < 32) return { point: predict(comet, 0.3), speed: 'max', arrive: 0 };
  }

  // Stay between the Comet and the targets.
  const ball = comet.pos;
  const span = pitch.hoopSpan;
  guardSpot.y = clamp(ball.y, span.minY, span.maxY);
  guardSpot.z = clamp(ball.z * AI.wardenFollow, -span.maxZ, span.maxZ);
  return { point: guardSpot, speed: 'max', arrive: 2.5, face: ball.clone() };
}

function swatter(ctx, r, memory, level) {
  const { stingers, comet, glint } = ctx;
  const isSwatter = (x) => x.role === 'swatter';

  // 0. Taming a caught Stinger: close in on the rival it will be thrown at.
  if (heldStinger(ctx, r)) {
    const target = pickStingerTarget(ctx, r);
    if (target) return { point: keepInside(ctx, target.pos.clone()), speed: 'max', arrive: AI.throwRange };
  }

  // 1. A Stinger is hunting a teammate: get in its way and catch it.
  let threat = null;
  let best = Infinity;
  for (const s of stingers) {
    if (s.launched || s.heldBy || !s.target || s.target.team !== r.team || s.target === r) continue;
    const d = s.pos.distanceTo(r.pos);
    const priority = d * (s.target.hasComet ? 0.5 : 1) * (s.target.isPlayer ? 0.7 : 1);
    if (d < 60 && priority < best) {
      best = priority;
      threat = s;
    }
  }
  if (threat && rank(ctx, r, isSwatter, (x) => x.pos.distanceTo(threat.pos)) === 0) {
    const point = threat.pos.clone().lerp(threat.target.pos, 0.25);
    return { point, speed: 'boost', arrive: 0 };
  }

  // 2. Go and meet a free Stinger to catch it.
  let nearest = null;
  let nd = 45;
  for (const s of stingers) {
    if (s.heldBy || (s.launched && s.launchTeam === r.team)) continue;
    const d = s.pos.distanceTo(r.pos);
    if (d < nd) {
      nd = d;
      nearest = s;
    }
  }
  if (nearest) return { point: predict(nearest, 0.2), speed: 'max', arrive: 0 };

  // 3. Escort: one swatter shadows the play, the other guards the tracker once the Glint is out.
  const tracker = ctx.riders.find((x) => x.team === r.team && x.role === 'tracker');
  const escortTracker = r.index % 2 === 1 && glint.active && tracker;
  const anchor = escortTracker ? tracker : comet.holder?.team === r.team ? comet.holder : comet;
  const point = anchor.pos.clone().add(tmp.set(0, 4, lane(ctx, r) * 0.5));
  return { point: keepInside(ctx, point), speed: 'max', arrive: 5 };
}

function tracker(ctx, r, memory, level) {
  const g = ctx.glint;
  if (!g.visible || g.heldBy) memory.noticeAt = undefined;
  else if (memory.noticeAt === undefined) memory.noticeAt = g.age + randIn(level.glintNotice) * (memory.seenGlint ? 0.5 : 1);
  if (!g.visible || g.heldBy || g.age < memory.noticeAt) {
    // Circle high above the pitch, scanning for the Glint.
    const side = ctx.pitch.attackSign(r.team) > 0 ? 0 : Math.PI;
    const a = ctx.time * 0.22 + side;
    const s = ctx.pitch.scale;
    const y = (36 + Math.sin(ctx.time * 0.5) * 4) * ctx.pitch.heightScale;
    return { point: new THREE.Vector3(Math.cos(a) * 40 * s, y, Math.sin(a) * 22 * s), speed: 'cruise', arrive: 0 };
  }
  memory.seenGlint = true;
  const d = g.pos.distanceTo(r.pos);
  const reach = d < RE.glintRadius * 0.8 && Math.random() < level.glintGrabChance * (1 + g.fatigue * AI.tiredGrab);
  return { point: predict(g, clamp(d / 30, 0.1, 0.6)), speed: d > 10 ? 'boost' : 'max', arrive: 0, action: reach ? { type: 'reach', target: g.pos } : null };
}

export const BRAINS = { striker, warden, swatter, tracker };
