import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { clamp, randIn } from '../core/math.js';
import { bestPassTarget, bestShotHoop, nearestEnemyDistance } from './actions.js';

// One decision function per role. Each returns a goal for the steering layer:
// { point, speed: 'hover' | 'cruise' | 'max' | 'boost', arrive?, action? }
// Actions: { type: 'throw', pos, vel, quality } | { type: 'grab', chance }

const AI = CONFIG.ai;
const ZERO = new THREE.Vector3();
const tmp = new THREE.Vector3();

const predict = (body, seconds) => body.pos.clone().addScaledVector(body.vel, seconds);

/** Position of `rider` in a ranking of teammates matching `filter`, sorted by `metric` (0 = best). */
function rank(ctx, rider, filter, metric) {
  const mine = metric(rider);
  let better = 0;
  for (const r of ctx.riders) if (r !== rider && r.team === rider.team && filter(r) && metric(r) < mine) better++;
  return better;
}

/** Spreads riders of the same role across the width of the pitch. */
function lane(ctx, rider) {
  const same = ctx.riders.filter((r) => r.team === rider.team && r.role === rider.role);
  const i = same.indexOf(rider);
  return (i - (same.length - 1) / 2) * AI.supportSpread;
}

function keepInside(ctx, point) {
  ctx.pitch.clampInside(point, 0.88);
  point.y = clamp(point.y, 5, 34);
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

function striker(ctx, r, memory, level) {
  const { comet, pitch } = ctx;
  if (r.hasComet) {
    const goal = pitch.attackedGoal(r.team);
    const toGoal = tmp.subVectors(goal, r.pos);
    const dist = toGoal.length();
    if (dist < AI.shootRange && r.forward.dot(toGoal.normalize()) > 0.45) {
      return {
        point: goal.clone(), speed: 'max', arrive: 0,
        action: { type: 'throw', pos: bestShotHoop(ctx, r.team), vel: ZERO, quality: randIn(level.shotQuality) },
      };
    }
    if (nearestEnemyDistance(ctx, r) < AI.pressureRadius || memory.holdTime > AI.maxHoldTime) {
      const mate = bestPassTarget(ctx, r);
      if (mate) {
        return {
          point: goal.clone(), speed: 'max', arrive: 0,
          action: { type: 'throw', pos: mate.pos, vel: mate.vel, quality: randIn(level.passQuality) },
        };
      }
    }
    const attack = pitch.attackSign(r.team);
    const point = new THREE.Vector3(goal.x - attack * 16, goal.y + 1, clamp(lane(ctx, r) * 0.6, -10, 10));
    return { point, speed: nearestEnemyDistance(ctx, r) > 12 ? 'boost' : 'max', arrive: 0 };
  }

  const carrier = comet.holder;
  const isStriker = (x) => x.role === 'striker';
  if (carrier && carrier.team === r.team) return support(ctx, r, carrier);
  if (carrier) {
    if (rank(ctx, r, isStriker, (x) => x.pos.distanceTo(carrier.pos)) < 2) {
      return { point: predict(carrier, 0.4), speed: 'boost', arrive: 0 };
    }
    return mark(ctx, r, carrier);
  }
  // Loose Comet: the closest striker chases it, the second one too if it is near.
  const d = comet.pos.distanceTo(r.pos);
  const place = rank(ctx, r, isStriker, (x) => x.pos.distanceTo(comet.pos));
  if (!comet.dead && (place === 0 || (place === 1 && d < 25))) {
    return { point: predict(comet, clamp(d / 30, 0, 0.8)), speed: 'boost', arrive: 0 };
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
          action: { type: 'throw', pos: mate.pos, vel: mate.vel, quality: randIn(level.passQuality) },
        };
      }
      return { point: new THREE.Vector3(home.x + inward * 35, 16, 0), speed: 'max', arrive: 0 };
    }
    return { point: guardSpot, speed: 'cruise', arrive: 3 };
  }

  if (!comet.holder && !comet.dead) {
    // Shot on the way: meet it where it crosses the hoop line.
    const vx = comet.vel.x;
    if (vx * inward < -4) {
      const t = (home.x + inward * 1.5 - comet.pos.x) / vx;
      if (t > 0 && t < 2.5) {
        const cross = predict(comet, t);
        cross.y -= 0.5 * CONFIG.balls.comet.gravity * t * t;
        if (Math.abs(cross.z) < 20 && cross.y < 30) return { point: cross, speed: 'boost', arrive: 0 };
      }
    }
    if (comet.pos.distanceTo(home) < 32) return { point: predict(comet, 0.3), speed: 'max', arrive: 0 };
  }

  // Stay between the Comet and the hoops.
  const ball = comet.pos;
  guardSpot.y = clamp(ball.y, 11, 20);
  guardSpot.z = clamp(ball.z * 0.3, -11, 11);
  return { point: guardSpot, speed: 'max', arrive: 2.5 };
}

function swatter(ctx, r, memory, level) {
  const { stingers, comet, glint } = ctx;
  const isSwatter = (x) => x.role === 'swatter';

  // 1. A Stinger is hunting a teammate: cut it off.
  let threat = null;
  let best = Infinity;
  for (const s of stingers) {
    if (s.launched || s.lockedBy || !s.target || s.target.team !== r.team || s.target === r) continue;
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

  // 2. Go and meet a free Stinger to bat it.
  let nearest = null;
  let nd = 45;
  for (const s of stingers) {
    if (s.lockedBy || (s.launched && s.launchTeam === r.team)) continue;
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
  if (!g.visible) memory.noticeAt = undefined;
  else if (memory.noticeAt === undefined) memory.noticeAt = g.age + randIn(level.glintNotice) * (memory.seenGlint ? 0.5 : 1);
  if (!g.visible || g.age < memory.noticeAt) {
    // Circle high above the pitch, scanning for the Glint.
    const side = ctx.pitch.attackSign(r.team) > 0 ? 0 : Math.PI;
    const a = ctx.time * 0.22 + side;
    return { point: new THREE.Vector3(Math.cos(a) * 40, 36 + Math.sin(ctx.time * 0.5) * 4, Math.sin(a) * 22), speed: 'cruise', arrive: 0 };
  }
  memory.seenGlint = true;
  const d = g.pos.distanceTo(r.pos);
  const action = d < CONFIG.balls.glint.grabRadius ? { type: 'grab', chance: level.glintGrabChance } : null;
  return { point: predict(g, clamp(d / 30, 0.1, 0.6)), speed: d > 10 ? 'boost' : 'max', arrive: 0, action };
}

export const BRAINS = { striker, warden, swatter, tracker };
