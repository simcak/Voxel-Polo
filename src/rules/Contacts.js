import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { catchStinger, catchable, dropComet, heldStinger } from '../control/actions.js';

const S = CONFIG.balls.stinger;
const SC = CONFIG.stingerCatch;
const RE = CONFIG.reach;
const push = new THREE.Vector3();

/** Ball contacts: catching the Comet, Stingers caught or stinging, and trackers reaching the Glint. */
export function resolveContacts(ctx) {
  catchComet(ctx);
  stingerHits(ctx);
  reachGlint(ctx);
}

function catchComet(ctx) {
  const { comet, events } = ctx;
  if (comet.holder || comet.dead) return;
  let best = null;
  let bestD = Infinity;
  for (const r of ctx.riders) {
    if (!comet.canBeCaughtBy(r)) continue;
    const d = r.pos.distanceTo(comet.pos);
    if (d < r.roleCfg.catchRadius * r.catchBonus * r.catchMultiplier + comet.radius && d < bestD) {
      best = r;
      bestD = d;
    }
  }
  if (!best) return;

  const thrower = comet.lastThrower;
  const fromThrow = thrower && thrower !== best && ctx.time - comet.throwTime < 5;
  let kind = 'pickup';
  if (fromThrow) kind = thrower.team === best.team ? 'pass' : 'intercept';
  if (kind === 'pass') thrower.stats.passes++;
  if (kind === 'intercept' && best.role === 'warden') best.stats.saves++;
  comet.attach(best);
  comet.lastThrower = null;
  best.caught();
  events.emit('catch', { rider: best, from: thrower, kind });
}

/** A swatter with raised hands catches a Stinger arriving from the front, as long as his hands are free. */
function catches(ctx, rider, stinger, distance) {
  return rider.catching && distance <= SC.radius && catchable(stinger, rider) && !heldStinger(ctx, rider);
}

function stingerHits(ctx) {
  for (const s of ctx.stingers) {
    if (s.heldBy) continue;
    for (const r of ctx.riders) {
      if (!r.ready || r.invuln > 0 || r.frozen) continue;
      const rivalThrow = s.launched && s.launchTeam !== r.team;
      if (s.launched ? !rivalThrow : r === s.ignored && s.ignoreTimer > 0) continue;
      const d = s.pos.distanceTo(r.pos);
      if (catches(ctx, r, s, d)) {
        catchStinger(ctx, r, s);
        break;
      }
      if (d > S.hitRadius + (r.untouchable ? S.bubbleReach : 0)) continue;

      if (r.protectedTime > 0 || (r.shield && !rivalThrow)) {
        // The bubble (or a warden's throw-out) shrugs off a Stinger; only one thrown by a rival pops a bubble.
        s.bounceOff(r);
        ctx.events.emit('shield:block', { rider: r });
        break;
      }
      if (r.shield) ctx.events.emit('shield:pop', { rider: r });
      push.subVectors(r.pos, s.pos).normalize();
      push.y = Math.max(push.y, S.liftOnHit);
      const by = s.launched ? s.launchedBy : null;
      dropComet(ctx, r);
      r.stunBy(push.normalize());
      r.stats.stung++;
      if (by) by.stats.hits++;
      s.bounceOff(r);
      ctx.events.emit('stung', { rider: r, by, stinger: s });
      break;
    }
  }
}

/** A reaching tracker grabs the Glint as soon as it is inside the stretched radius. */
function reachGlint(ctx) {
  const g = ctx.glint;
  if (!g.active || !g.visible || g.heldBy) return;
  for (const r of ctx.riders) {
    if (r.role !== 'tracker' || !r.ready || !r.reaching || r.frozen) continue;
    if (g.tryGrab(r, RE.glintRadius)) {
      r.reachSucceeded();
      ctx.events.emit('glint:grab', { rider: r });
      return;
    }
  }
}
