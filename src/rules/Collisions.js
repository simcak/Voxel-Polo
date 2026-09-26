import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { dropComet, isProtectedWarden } from '../control/actions.js';

const PH = CONFIG.physics;
const FOUL = CONFIG.rules.foul;
const n = new THREE.Vector3();
const push = new THREE.Vector3();
const mid = new THREE.Vector3();
/** Barrel rolls soften bumps and rams: a well-timed roll keeps the Comet in your hands. */
const felt = (rider, dv) => (rider.trick?.def.dodge ? dv * PH.dodgeFactor : dv);

/**
 * Rider-to-rider collisions as mass-weighted impulses. How hard each rider is hit
 * (their change of speed) decides the result: a wobble, the Comet knocked loose, or a stun.
 * Untouchable riders (typing bubble, a warden's throw-out) are immovable and unaffected.
 * Every change goes through rider methods, so the LAN server can forward it to a remote player.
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
      const dvA = felt(a, j * invA);
      const dvB = felt(b, j * invB);
      if (invA) a.scaleSpeed(Math.max(0.2, 1 - dvA / 25));
      if (invB) b.scaleSpeed(Math.max(0.2, 1 - dvB / 25));
      if (ramA) a.endShove();
      if (ramB) b.endShove();

      const fouler = aggressorIsA ? a : b;
      if (checkFoul(ctx, fouler, aggressorIsA ? b : a, aggressorIsA ? dvB : dvA, aggressorIsA ? ramA : ramB)) continue;
      impact(ctx, a, b, dvA, -1);
      impact(ctx, b, a, dvB, 1);
      const strength = Math.max(dvA, dvB);
      if (strength >= PH.bumpDv) ctx.events.emit('bump', { a, b, strength, pos: mid.addVectors(a.pos, b.pos).multiplyScalar(0.5).clone() });
    }
  }
}

function impact(ctx, victim, other, dv, sign) {
  if (victim.untouchable || victim.mode !== 'fly') return;
  push.copy(n).multiplyScalar(sign);
  if (dv >= PH.stunDv) {
    knockComet(ctx, victim, other, push);
    victim.stunBy(push, CONFIG.flight.stunTime * 0.7);
    ctx.events.emit('knockdown', { rider: victim, by: other });
  } else if (dv >= PH.knockDv) {
    knockComet(ctx, victim, other, push);
    victim.addRecover(PH.knockRecover);
  } else if (dv >= PH.bumpDv) {
    victim.addRecover(PH.bumpRecover);
  }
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
