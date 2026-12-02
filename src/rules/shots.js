import * as THREE from 'three';
import { CONFIG } from '../config.js';

const SHOT = CONFIG.rules.shot;
const C = CONFIG.balls.comet;

/**
 * Where a loose Comet flying at the goal of `team` crosses its plane (rules.shot.plane in front of it): { point, t }
 * when it gets there within rules.shot.time seconds, else null. Bot wardens read shots with it (and then misjudge them
 * a little), the page marks it for a player in goal.
 * Exact for the Comet's flight (Comet.update): air drag k slows it by e^(-kt) while gravity g pulls it down, so it
 * covers v0 (1 - e^(-kt)) / k and drops by (g / k) (t - (1 - e^(-kt)) / k).
 */
export function shotCrossing(ctx, team, out = new THREE.Vector3()) {
  const { comet, pitch } = ctx;
  if (comet.holder || comet.dead) return null;
  const inward = -pitch.defendSide(team);
  const vx = comet.vel.x;
  if (vx * inward >= -SHOT.speed) return null;
  const k = comet.passTarget ? C.passDrag : C.drag;
  const share = (k * (pitch.goalOf(team).pos.x + inward * SHOT.plane - comet.pos.x)) / vx; // 1 - e^(-kt)
  if (share <= 0 || share >= 1) return null; // past the plane already, or it slows down before getting there
  const t = -Math.log(1 - share) / k;
  if (t >= SHOT.time) return null;
  out.copy(comet.vel).multiplyScalar(share / k).add(comet.pos);
  out.y += (C.gravity / k) * (share / k - t);
  return { point: out, t };
}
