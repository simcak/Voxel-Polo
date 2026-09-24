import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { dropComet } from '../control/actions.js';

const C = CONFIG.balls.comet;
const S = CONFIG.balls.stinger;
const push = new THREE.Vector3();

/** Everything that happens when bodies touch: catches, Stinger hits and tackles. */
export function resolveContacts(ctx) {
  catchComet(ctx);
  stingerHits(ctx);
  tackles(ctx);
}

function catchComet(ctx) {
  const { comet, events } = ctx;
  if (comet.holder || comet.dead) return;
  let best = null;
  let bestD = Infinity;
  for (const r of ctx.riders) {
    if (!comet.canBeCaughtBy(r)) continue;
    const d = r.pos.distanceTo(comet.pos);
    if (d < r.roleCfg.catchRadius * r.catchBonus + comet.radius && d < bestD) {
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
  events.emit('catch', { rider: best, from: thrower, kind });
}

function stingerHits(ctx) {
  for (const s of ctx.stingers) {
    if (s.lockedBy) continue;
    for (const r of ctx.riders) {
      if (!r.ready || r.invuln > 0) continue;
      if (s.launched ? s.launchTeam === r.team : r === s.ignored && s.ignoreTimer > 0) continue;
      if (s.pos.distanceTo(r.pos) > S.hitRadius) continue;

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

/** Ramming the Comet carrier fast enough knocks the ball loose into the tackler's hands. */
function tackles(ctx) {
  const { comet, events } = ctx;
  const carrier = comet.holder;
  if (!carrier) return;
  for (const r of ctx.riders) {
    if (r.team === carrier.team || !r.ready || !r.canCatch || r.cooldowns.tackle > 0) continue;
    if (r.pos.distanceTo(carrier.pos) > 2) continue;
    r.cooldowns.tackle = 1.2;
    if (push.subVectors(r.vel, carrier.vel).length() < C.stealSpeed) {
      events.emit('bump', { rider: r, carrier });
      continue;
    }
    comet.attach(r);
    carrier.stunBy(push.subVectors(carrier.pos, r.pos).normalize().multiplyScalar(0.5), C.tackleStun);
    r.stats.steals++;
    events.emit('steal', { rider: r, victim: carrier });
    return;
  }
}
