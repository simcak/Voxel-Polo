import { CONFIG } from '../config.js';
import { armed, claimBeacon, loadMissile, missileHit } from '../control/actions.js';

const B = CONFIG.beacons;
const MS = CONFIG.missiles;

/** Ball contacts: catching the Comet, gunners reaching beacons, missiles hitting rivals. */
export function resolveContacts(ctx) {
  catchComet(ctx);
  beacons(ctx);
  missileHits(ctx);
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

/**
 * The first gunner with room on his rails to fly into a free beacon claims it. A claim runs out (the beacon is lost)
 * when its gunner cannot fly any more or the typing takes longer than the server waits.
 */
function beacons(ctx) {
  for (const b of ctx.beacons) {
    if (b.state === 'claimed') {
      const r = b.claimedBy;
      if (b.timer <= 0 || !r.ready || r.frozen) loadMissile(ctx, r, b, false);
      continue;
    }
    if (!b.free || !armed(ctx)) continue;
    for (const r of ctx.riders) {
      if (!r.roleCfg.missiles || !r.ready || r.frozen || r.claiming || r.ammo.length >= MS.max) continue;
      if (r.pos.distanceTo(b.pos) > B.radius) continue;
      claimBeacon(ctx, r, b);
      break;
    }
  }
}

/**
 * A missile hits the first rival it comes close to. A warden's protected throw-out blocks it; a typing bubble pops;
 * it flies through a rival in the dodge window of a barrel roll (told once, so both sides see why nothing happened).
 */
function missileHits(ctx) {
  for (const m of ctx.missiles) {
    if (!m.alive) continue;
    for (const r of ctx.riders) {
      if (r.team === m.team || !r.ready || r.frozen) continue;
      if (r.pos.distanceTo(m.pos) > MS.hitRadius + (r.untouchable ? MS.bubbleReach : 0)) continue;
      if (r.invuln > 0) {
        if (r.dodging && !m.dodged) ctx.events.emit('missile:dodged', { rider: r, by: m.shooter });
        m.dodged ||= r.dodging;
        continue;
      }
      m.alive = false;
      if (r.protectedTime > 0) {
        ctx.events.emit('shield:block', { rider: r, by: m.shooter });
        break;
      }
      if (r.shield) ctx.events.emit('shield:pop', { rider: r });
      missileHit(ctx, r, m);
      break;
    }
  }
}
