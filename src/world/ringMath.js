// Flying through a ring: pure geometry, shared by the game (and usable by the server to check a proof).

const ALONG = 1e-9;              // metres: a step must move at least this far through the ring's plane

/** The direction to fly through a ring of yaw `yaw` (radians, the game's convention: forward = (sin, 0, cos)). */
export const ringNormal = (yaw) => ({ x: Math.sin(yaw), y: 0, z: Math.cos(yaw) });

/**
 * Did the flight from `a` to `b` (points { x, y, z }) pass through `ring` ({ position, radius, yaw }) the right way?
 * The segment must cross the ring's plane forwards, at a point within its radius.
 */
export function ringPassed(a, b, ring) {
  const n = ringNormal(ring.yaw);
  const p = ring.position;
  const da = (a.x - p.x) * n.x + (a.y - p.y) * n.y + (a.z - p.z) * n.z;
  const db = (b.x - p.x) * n.x + (b.y - p.y) * n.y + (b.z - p.z) * n.z;
  if (!(da < 0 && db >= 0) || db - da < ALONG) return false;
  const t = da / (da - db);
  const x = a.x + (b.x - a.x) * t - p.x;
  const y = a.y + (b.y - a.y) * t - p.y;
  const z = a.z + (b.z - a.z) * t - p.z;
  return Math.hypot(x, y, z) <= ring.radius;
}
