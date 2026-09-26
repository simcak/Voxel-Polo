// Rider poses as data: joint angles in radians.
//   spine.lean  forward bend        spine.twist  turn the chest        spine.side  lean sideways
//   head.pitch  + looks down        head.yaw     turn the head
//   armX.fwd    + raises the arm forward (≈1.6 straight ahead, ≈3 straight up)
//   armX.out    + swings the arm away from the body     armX.elbow  + bends the elbow
//   legX.fwd    + lifts the thigh forward                legX.out    + spreads the leg      legX.knee  + bends the knee
// Base poses fill every joint; action poses override only the joints they list and are blended on top.

export const JOINTS = [
  'spine.lean', 'spine.twist', 'spine.side', 'head.pitch', 'head.yaw',
  'armL.fwd', 'armL.out', 'armL.elbow', 'armR.fwd', 'armR.out', 'armR.elbow',
  'legL.fwd', 'legL.out', 'legL.knee', 'legR.fwd', 'legR.out', 'legR.knee',
];

const both = (limb, values) => {
  const out = {};
  for (const side of ['L', 'R']) for (const [k, v] of Object.entries(values)) out[`${limb}${side}.${k}`] = v;
  return out;
};

export const BASE_POSES = {
  ride: {
    'spine.lean': 0.45, 'head.pitch': -0.3,
    ...both('arm', { fwd: 1.15, out: 0.12, elbow: 0.55 }),
    ...both('leg', { fwd: 1.3, out: 0.2, knee: 1.55 }),
  },
  hover: {
    'spine.lean': 0.18, 'head.pitch': -0.1,
    ...both('arm', { fwd: 1.0, out: 0.15, elbow: 0.7 }),
    ...both('leg', { fwd: 1.2, out: 0.25, knee: 1.5 }),
  },
  stand: {
    'spine.lean': 0.05,
    ...both('arm', { fwd: 0.05, out: 0.12, elbow: 0.15 }),
  },
  lying: {
    'head.pitch': -0.2,
    ...both('arm', { fwd: 0.3, out: 1.25, elbow: 0.3 }),
    ...both('leg', { fwd: 0.1, out: 0.3, knee: 0.2 }),
  },
  crouch: {
    'spine.lean': 0.7,
    ...both('arm', { fwd: 1.2, out: 0.1, elbow: 0.4 }),
    ...both('leg', { fwd: 1.1, out: 0.1, knee: 1.6 }),
  },
};

export const ACTION_POSES = {
  hold: { 'armR.fwd': 0.9, 'armR.out': 0.45, 'armR.elbow': 1.1 },
  windup: { 'armR.fwd': 2.7, 'armR.out': 0.35, 'armR.elbow': 1.5, 'spine.twist': 0.45, 'head.yaw': -0.2 },
  throw: { 'armR.fwd': 1.5, 'armR.out': -0.1, 'armR.elbow': 0.05, 'spine.twist': -0.35, 'spine.lean': 0.65 },
  catch: { ...both('arm', { fwd: 1.7, out: -0.15, elbow: 0.2 }) },
  reach: { 'armR.fwd': 1.9, 'armR.out': 0.05, 'armR.elbow': 0, 'armL.fwd': 1.4, 'armL.elbow': 0.1, 'spine.lean': 0.75, 'head.pitch': -0.55 },
  block: { ...both('arm', { fwd: 1.3, out: 1.35, elbow: 0.05 }), 'spine.lean': 0.2 },
  catchReady: { ...both('arm', { fwd: 1.45, out: 0.35, elbow: 0.6 }), 'spine.lean': 0.3 },
  catchUp: { ...both('arm', { fwd: 1.95, out: 0.1, elbow: 0.1 }), 'spine.lean': 0.15, 'head.pitch': -0.2 },
  holdStinger: { ...both('arm', { fwd: 1.35, out: -0.2, elbow: 1.2 }), 'spine.lean': 0.35 },
  shove: { 'spine.lean': 0.95, 'spine.twist': 0.35, 'armL.fwd': 1.3, 'armL.out': 0.3, 'armL.elbow': 1.5, 'armR.fwd': 1.0, 'armR.elbow': 1.6, 'head.pitch': 0.1 },
  cheer: { ...both('arm', { fwd: 2.9, out: 0.35, elbow: 0.25 }), 'spine.lean': 0.1, 'head.pitch': -0.5 },
  type: { ...both('arm', { fwd: 0.9, out: -0.25, elbow: 1.5 }), 'head.pitch': 0.3 },
  flail: { ...both('arm', { fwd: 0.6, out: 1.4, elbow: 0.4 }), ...both('leg', { out: 0.5 }) },
  pickup: { 'spine.lean': 1.1, 'armR.fwd': 1.4, 'armR.elbow': 0.2, 'armL.fwd': 1.2, 'head.pitch': 0.4 },
  tuck: { 'spine.lean': 0.85, 'head.pitch': -0.65, ...both('arm', { fwd: 1.35, out: 0.05, elbow: 0.25 }), ...both('leg', { knee: 1.8 }) },
  backpedal: { 'spine.lean': -0.12, 'head.pitch': 0.05, ...both('arm', { fwd: 1.25, out: 0.35, elbow: 0.45 }) },
  guard: { 'spine.lean': 0.12, ...both('arm', { fwd: 1.2, out: 0.55, elbow: 0.5 }), ...both('leg', { out: 0.35 }) },
  bench: { 'spine.lean': -0.05, 'head.pitch': 0.15, ...both('arm', { fwd: 1.25, out: -0.55, elbow: 2.1 }) },
};

export function copyPose(out, pose) {
  for (const k of JOINTS) out[k] = pose[k] ?? 0;
  return out;
}

/** Moves `out` towards `pose` by `weight` (0..1), only for the joints the pose lists. */
export function blendPose(out, pose, weight) {
  if (weight <= 0) return out;
  for (const [k, v] of Object.entries(pose)) out[k] += (v - out[k]) * Math.min(1, weight);
  return out;
}
