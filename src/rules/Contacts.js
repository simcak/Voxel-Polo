import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { dropComet } from '../control/actions.js';

const S = CONFIG.balls.stinger;
const RE = CONFIG.reach;
const A = CONFIG.animation;
const push = new THREE.Vector3();

/** Ball contacts: catching the Comet, Stinger hits and trackers reaching the Glint. */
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
  if (best.reaching) best.reachSucceeded();
  if (best.trick) best.trick.caught = true;
  best.anim.catch = A.catch;
  events.emit('catch', { rider: best, from: thrower, kind });
}

function stingerHits(ctx) {
  for (const s of ctx.stingers) {
    if (s.lockedBy) continue;
    for (const r of ctx.riders) {
      if (!r.ready || r.invuln > 0) continue;
      const rivalBat = s.launched && s.launchTeam !== r.team;
      if (s.launched ? !rivalBat : r === s.ignored && s.ignoreTimer > 0) continue;
      if (s.pos.distanceTo(r.pos) > S.hitRadius + (r.shield ? 0.8 : 0)) continue;

      if (r.shield && !rivalBat) {
        // The bubble shrugs off a hunting Stinger; only a rival swatter's shot pops it.
        s.bounceOff(r);
        ctx.events.emit('shield:block', { rider: r });
        break;
      }
      if (r.shield) ctx.events.emit('shield:pop', { rider: r });
      push.subVectors(r.pos, s.pos).normalize();
      push.y = Math.max(push.y, 0.25);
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
    if (r.role !== 'tracker' || !r.ready || !r.reaching) continue;
    if (g.tryGrab(r, RE.glintRadius)) {
      r.reachSucceeded();
      ctx.events.emit('glint:grab', { rider: r });
      return;
    }
  }
}
