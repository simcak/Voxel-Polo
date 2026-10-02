// @ts-check
// Checks the proof of a RINGS flight (ChallengeProof): the token of challenge:start, the ring times growing, a flight
// sample at every ring when it was passed, no sample faster than the fastest possible flight, enough samples, the time
// matching the server's clock and not shorter than the route at top speed. Pure: the caller gives the clock and speed.
import { CHALLENGE_PROOF } from '../../../shared/src/constants.js';

const MS = 1000;
const SAMPLE_LENGTH = 4;

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const point = (s) => ({ x: s[1], y: s[2], z: s[3] });

/** Where the samples put the rider at `t` (linear between the two around it). */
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
 * @param {{ challenge: any, run: { challenge_id: string, started_at: number, used: number } | null, timeMs: number,
 *   proof: { ringTimesMs: number[], samples: number[][] }, now: number, maxSpeed: number, tolerance: any }} a
 *   maxSpeed in m/s with its tolerance already applied
 * @returns {string | null} why the attempt does not hold, or null
 */
export function checkRun({ challenge, run, timeMs, proof, now, maxSpeed, tolerance: T }) {
  if (!run || run.used || run.challenge_id !== challenge.id) return 'token';
  const rings = challenge.rings;
  const times = proof.ringTimesMs;
  const samples = proof.samples;
  if (!(timeMs > 0) || timeMs > challenge.timeLimitSec * MS) return 'time limit';
  if (timeMs > now - run.started_at + T.latencyToleranceMs) return 'faster than the clock';
  if (times.length !== rings.length || !times.every(Number.isFinite)) return 'ring times';
  for (let i = 0; i < times.length; i++) if (!(times[i] > (i ? times[i - 1] : 0))) return 'ring order';
  if (Math.abs(timeMs - times[times.length - 1]) > T.finishToleranceMs) return 'finish time';
  if (samples.length < (timeMs / MS) * CHALLENGE_PROOF.sampleHz * T.minSampleCoverage) return 'too few samples';
  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    if (s.length !== SAMPLE_LENGTH || !s.every(Number.isFinite)) return 'sample';
    if (i === 0) continue;
    const dt = s[0] - samples[i - 1][0];
    if (dt <= 0) return 'sample order';
    if (dist(point(s), point(samples[i - 1])) > (maxSpeed * dt) / MS + T.sampleSlackMeters) return 'too fast';
  }
  for (let i = 0; i < rings.length; i++) {
    if (dist(positionAt(samples, times[i]), rings[i].position) > rings[i].radius + T.ringTolerance) return `missed ring ${i + 1}`;
  }
  // The shortest route: centre to centre, less what a ring lets you cut (its width on both sides).
  let route = 0;
  let from = challenge.position;
  for (const r of rings) {
    route += dist(from, r.position) - 2 * (r.radius + T.ringTolerance);
    from = r.position;
  }
  if (timeMs < (Math.max(0, route) / maxSpeed) * MS) return 'shorter than the route';
  return null;
}
