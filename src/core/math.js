import * as THREE from 'three';

export const DEG = Math.PI / 180;
export const TAU = Math.PI * 2;
export const UP = new THREE.Vector3(0, 1, 0);

/** A vector from its [x, y, z] (the form of network payloads). */
export const vec3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);

export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const easeInOut = (t) => t * t * (3 - 2 * t);

/** Frame-rate independent smoothing factor for lerp. */
export const dampFactor = (sharpness, dt) => 1 - Math.exp(-sharpness * dt);
export const damp = (a, b, sharpness, dt) => lerp(a, b, dampFactor(sharpness, dt));

/** Moves `value` towards `target` by at most `step`. */
export const approach = (value, target, step) =>
  value < target ? Math.min(value + step, target) : Math.max(value - step, target);

export const rand = (a, b) => a + Math.random() * (b - a);
export const randIn = ([a, b]) => rand(a, b);
export const pick = (list) => list[Math.floor(Math.random() * list.length)];

export function wrapAngle(a) {
  a = (a + Math.PI) % TAU;
  if (a < 0) a += TAU;
  return a - Math.PI;
}

/** Riders and models face +Z at yaw 0; positive pitch points the nose up. */
export function dirFromYawPitch(yaw, pitch, out = new THREE.Vector3()) {
  const c = Math.cos(pitch);
  return out.set(Math.sin(yaw) * c, Math.sin(pitch), Math.cos(yaw) * c);
}

export function rightFromYaw(yaw, out = new THREE.Vector3()) {
  return out.set(-Math.cos(yaw), 0, Math.sin(yaw));
}

export function yawOf(v) {
  return Math.atan2(v.x, v.z);
}

export function pitchOf(v) {
  const len = v.length() || 1;
  return Math.asin(clamp(v.y / len, -1, 1));
}

/** Rotates `dir` (unit) by a random angle of up to `maxAngle` radians. */
export function scatterDirection(dir, maxAngle) {
  if (maxAngle <= 0) return dir;
  const axis = new THREE.Vector3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).cross(dir);
  if (axis.lengthSq() < 1e-6) return dir;
  return dir.applyAxisAngle(axis.normalize(), rand(0.35, 1) * maxAngle).normalize();
}

/** Deterministic PRNG so the scenery is identical on every load. */
export function seededRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
