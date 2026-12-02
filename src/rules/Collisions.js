import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { dropComet, isProtectedWarden } from '../control/actions.js';

const PH = CONFIG.physics;
const RAM = PH.ram;
const FOUL = CONFIG.rules.foul;
const n = new THREE.Vector3();
const push = new THREE.Vector3();
const mid = new THREE.Vector3();
/** Barrel rolls soften bumps and rams: a well-timed roll keeps the Comet in your hands. */
const dodged = (rider) => (rider.dodging ? PH.dodgeFactor : 1);

/**
 * Rider-to-rider collisions as mass-weighted impulses. Each rider feels the change of speed the impulse gives
 * them, weighted by where it came from (see `hitFrom`): a wobble, the Comet knocked loose, or a stun; a ram that
 * lands spins the rival out. The speed
 * the scooter keeps changes like in a real crash: head-on both riders brake (or bounce back), from behind you are
 * pushed on, from the side you lose speed and your line. A deliberate ram is aimed, so it hits as hard from behind
 * as from the side (physics.ram). Untouchable riders (typing bubble, a warden's throw-out) are immovable and
 * unaffected. Every change goes through rider methods, so the LAN server can forward it.
 */
export function resolveCollisions(ctx) {
  const riders = ctx.riders;
  const minDist = PH.riderRadius * 2;
  for (let i = 0; i < riders.length; i++) {
    const a = riders[i];
    if (a.mode !== 'fly' || a.frozen) continue;
    for (let k = i + 1; k < riders.length; k++) {
      const b = riders[k];
      if (b.mode !== 'fly' || b.frozen) continue;
      n.subVectors(b.pos, a.pos);
      const dist = n.length();
      if (dist >= minDist || dist < 1e-4) continue;
      n.divideScalar(dist);
      const invA = a.untouchable ? 0 : 1 / a.mass;
      const invB = b.untouchable ? 0 : 1 / b.mass;
      const invSum = invA + invB || 1;

      const overlap = minDist - dist;
      if (invA) a.nudge(n, -overlap * (invA / invSum));
      if (invB) b.nudge(n, overlap * (invB / invSum));
      if (!invA && !invB) continue;

      const closing = push.subVectors(a.vel, b.vel).dot(n);
      if (closing <= 0) continue;
      const ramA = a.shoveTime > 0;
      const ramB = b.shoveTime > 0;
      const aggressorIsA = a.vel.dot(n) >= -b.vel.dot(n); // who was moving harder into the other
      const j = ((1 + PH.restitution) * closing) / (invA + invB);
      if (invA) a.push(n, -j * invA);
      if (invB) b.push(n, j * invB);
      if (ramA) a.endShove();
      if (ramB) b.endShove();

      const fouler = aggressorIsA ? a : b;
      const foulDv = aggressorIsA ? j * invB * dodged(b) : j * invA * dodged(a);
      if (checkFoul(ctx, fouler, aggressorIsA ? b : a, foulDv, aggressorIsA ? ramA : ramB)) continue;
      const friendly = a.team === b.team;
      const hitA = hit(ctx, a, b, push.copy(n).negate(), j * invA, friendly, ramB);
      const hitB = hit(ctx, b, a, push.copy(n), j * invB, friendly, ramA);
      const strength = Math.max(hitA, hitB);
      if (strength >= PH.bumpDv) ctx.events.emit('bump', { a, b, strength, pos: mid.addVectors(a.pos, b.pos).multiplyScalar(0.5).clone() });
    }
  }
}

/**
 * Where a push along `dir` comes from for `rider`: `along` > 0 pushes them on (hit from behind), < 0 holds them back
 * (head-on), `lateral` is the part from the side (or from above or below).
 */
function hitFrom(rider, dir) {
  const along = dir.dot(rider.forward);
  return { along, lateral: Math.sqrt(Math.max(0, 1 - along * along)) };
}

/** What a hit of `dv` (m/s along `dir`) does to `victim`; `rammed` when `other` was ramming. Returns how hard it felt. */
function hit(ctx, victim, other, dir, dv, friendly, rammed) {
  if (victim.untouchable || victim.mode !== 'fly' || dv <= 0) return 0;
  const { along, lateral } = hitFrom(victim, dir);
  const soft = dodged(victim) * (friendly ? PH.teammate : 1);
  const ram = rammed && !friendly;
  const weight = lateral * PH.hit.side + Math.max(0, -along) * PH.hit.front + Math.max(0, along) * PH.hit.rear;
  const felt = dv * soft * (ram ? Math.max(weight, RAM.weight) : weight);
  victim.hitSpeed(dv * along, 1 - Math.min(PH.maxSideLoss, (lateral * dv * soft) / PH.sideSlow));
  if (felt >= PH.stunDv) {
    knockComet(ctx, victim, other, dir);
    victim.stunBy(dir, CONFIG.flight.stunTime * 0.7);
    ctx.events.emit('knockdown', { rider: victim, by: other });
  } else if (ram && felt >= RAM.knockDv && !(victim.hasComet && ctx.comet.secure)) {
    const hadComet = victim.hasComet;
    knockComet(ctx, victim, other, dir);
    victim.spinOut(RAM.spin);
    ctx.events.emit('rider:spin', { rider: victim, by: other, cause: 'ram', hadComet });
  } else if (felt >= PH.knockDv || (ram && felt >= RAM.knockDv)) {
    if (!ctx.comet.secure) knockComet(ctx, victim, other, dir); // tucked in tight right after a catch
    victim.addRecover(PH.knockRecover);
  } else if (felt >= PH.bumpDv) {
    victim.addRecover(PH.bumpRecover);
  }
  return felt;
}

function knockComet(ctx, victim, by, dir) {
  if (!victim.hasComet) return;
  dropComet(ctx, victim);
  ctx.comet.vel.addScaledVector(dir, PH.cometKnockSpeed);
  if (by.team !== victim.team) by.stats.steals++;
  ctx.events.emit('knock', { rider: by, victim });
}

/** Ramming (or crashing hard into) a rival warden in his crease is a foul: the rules take over, no impact. */
function checkFoul(ctx, attacker, victim, dv, ram) {
  if (attacker.team === victim.team || victim.untouchable || !isProtectedWarden(ctx, victim)) return false;
  if (dv < (ram ? FOUL.minImpact : FOUL.bumpImpact)) return false;
  ctx.events.emit('foul', { fouler: attacker, victim });
  return true;
}
