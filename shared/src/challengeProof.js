// @ts-check
// Checks the proof of a RINGS flight (ChallengeProof): the token of challenge:start, the ring times growing, a flight
// sample at every ring when it was passed, no sample faster than the fastest possible flight, enough samples, the time
// matching the clock and not shorter than the route at top speed. Pure: the caller gives the clock and the top speed.
// The server decides with it; the mocks of the frontend check the same way.
import { CHALLENGE_PROOF as P } from './constants.js';

/** @typedef {import('./types.js').Vec3} Vec3 */

const MS = 1000;
const SAMPLE_LENGTH = 4;

/** The distance of two points. @param {Vec3} a @param {Vec3} b */
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
/** @param {number[]} s @returns {Vec3} */
const point = (s) => ({ x: s[1], y: s[2], z: s[3] });

/**
 * Where the samples put the rider at `t` (linear between the two around it).
 * @param {number[][]} samples @param {number} t @returns {Vec3}
 */
function positionAt(samples, t) {
  if (t <= samples[0][0]) return point(samples[0]);
  for (let i = 1; i < samples.length; i++) {
    const [t1] = samples[i];
    if (t <= t1) {
      const [t0] = samples[i - 1];
      const k = (t - t0) / (t1 - t0);
      const a = point(samples[i - 1]);
      const b = point(samples[i]);
      return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k };
    }
  }
  return point(samples[samples.length - 1]);
}

/**
 * @param {{ challenge: { id: string, position: Vec3, timeLimitSec: number, rings: { position: Vec3, radius: number }[] },
 *   run: { challengeId: string, startedAt: number, used?: boolean | number } | null, timeMs: number,
 *   proof: { ringTimesMs: number[], samples: number[][] }, now: number, topSpeed: number }} a
 *   topSpeed: the fastest possible flight in m/s (CHALLENGE_PROOF.speedTolerance is added here)
 * @returns {string | null} why the attempt does not hold, or null
 */
export function checkRun({ challenge, run, timeMs, proof, now, topSpeed }) {
  if (!run || run.used || run.challengeId !== challenge.id) return 'token';
  const maxSpeed = topSpeed * (1 + P.speedTolerance);
  const rings = challenge.rings;
  const times = proof.ringTimesMs;
  const samples = proof.samples;
  if (!(timeMs > 0) || timeMs > challenge.timeLimitSec * MS) return 'time limit';
  if (timeMs > now - run.startedAt + P.latencyToleranceMs) return 'faster than the clock';
  if (times.length !== rings.length || !times.every(Number.isFinite)) return 'ring times';
  for (let i = 0; i < times.length; i++) if (!(times[i] > (i ? times[i - 1] : 0))) return 'ring order';
  if (Math.abs(timeMs - times[times.length - 1]) > P.finishToleranceMs) return 'finish time';
  if (samples.length < (timeMs / MS) * P.sampleHz * P.minSampleCoverage) return 'too few samples';
  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    if (s.length !== SAMPLE_LENGTH || !s.every(Number.isFinite)) return 'sample';
    if (i === 0) continue;
    const dt = s[0] - samples[i - 1][0];
    if (dt <= 0) return 'sample order';
    if (dist(point(s), point(samples[i - 1])) > (maxSpeed * dt) / MS + P.sampleSlackMeters) return 'too fast';
  }
  for (let i = 0; i < rings.length; i++) {
    if (dist(positionAt(samples, times[i]), rings[i].position) > rings[i].radius + P.ringTolerance) return `missed ring ${i + 1}`;
  }
  // The shortest route: centre to centre, less what a ring lets you cut (its width on both sides).
  let route = 0;
  let from = challenge.position;
  for (const r of rings) {
    route += dist(from, r.position) - 2 * (r.radius + P.ringTolerance);
    from = r.position;
  }
  if (timeMs < (Math.max(0, route) / maxSpeed) * MS) return 'shorter than the route';
  return null;
}
