// Rider poses as data: joint angles in radians.
//   spine.lean  forward bend        spine.twist  turn the chest        spine.side  lean sideways
//   head.pitch  + looks down        head.yaw     turn the head
//   armX.fwd    + raises the arm forward (≈1.6 straight ahead, ≈3 straight up)
//   armX.out    + swings the arm away from the body     armX.elbow  + bends the elbow
//   legX.fwd    + lifts the thigh forward                legX.out    + spreads the leg      legX.knee  + bends the knee
// Base poses fill every joint; action poses override only the joints they list and are blended on top. Poses of one
// side (hang, climb: hanging off the right of the scooter) get their mirror for the other side (mirrorPose).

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
  // Getting up after a fall: on one knee, a hand on the other.
  kneel: {
    'spine.lean': 0.45, 'head.pitch': -0.25,
    'armL.fwd': 0.7, 'armL.out': 0.15, 'armL.elbow': 0.9, 'armR.fwd': 0.35, 'armR.out': 0.35, 'armR.elbow': 0.4,
    'legL.fwd': 1.45, 'legL.out': 0.1, 'legL.knee': 1.7, 'legR.fwd': -0.15, 'legR.out': 0.15, 'legR.knee': 1.55,
  },
};

export const ACTION_POSES = {
  hold: { 'armR.fwd': 0.9, 'armR.out': 0.45, 'armR.elbow': 1.1 },
  windup: { 'armR.fwd': 2.7, 'armR.out': 0.35, 'armR.elbow': 1.5, 'spine.twist': 0.45, 'head.yaw': -0.2 },
  throw: { 'armR.fwd': 1.5, 'armR.out': -0.1, 'armR.elbow': 0.05, 'spine.twist': -0.35, 'spine.lean': 0.65 },
  catch: { ...both('arm', { fwd: 1.7, out: -0.15, elbow: 0.2 }) },
  reach: { 'armR.fwd': 1.9, 'armR.out': 0.05, 'armR.elbow': 0, 'armL.fwd': 1.4, 'armL.elbow': 0.1, 'spine.lean': 0.75, 'head.pitch': -0.55 },
  block: { ...both('arm', { fwd: 1.3, out: 1.35, elbow: 0.05 }), 'spine.lean': 0.2 },
  shove: { 'spine.lean': 0.95, 'spine.twist': 0.35, 'armL.fwd': 1.3, 'armL.out': 0.3, 'armL.elbow': 1.5, 'armR.fwd': 1.0, 'armR.elbow': 1.6, 'head.pitch': 0.1 },
  cheer: { ...both('arm', { fwd: 2.9, out: 0.35, elbow: 0.25 }), 'spine.lean': 0.1, 'head.pitch': -0.5 },
  type: { ...both('arm', { fwd: 0.9, out: -0.25, elbow: 1.5 }), 'head.pitch': 0.3 },
  flail: { ...both('arm', { fwd: 0.6, out: 1.4, elbow: 0.4 }), ...both('leg', { out: 0.5 }) },
  tuck: { 'spine.lean': 0.85, 'head.pitch': -0.65, ...both('arm', { fwd: 1.35, out: 0.05, elbow: 0.25 }), ...both('leg', { knee: 1.8 }) },
  backpedal: { 'spine.lean': -0.12, 'head.pitch': 0.05, ...both('arm', { fwd: 1.25, out: 0.35, elbow: 0.45 }) },
  guard: { 'spine.lean': 0.12, ...both('arm', { fwd: 1.2, out: 0.55, elbow: 0.5 }), ...both('leg', { out: 0.35 }) },
  bench: { 'spine.lean': -0.05, 'head.pitch': 0.15, ...both('arm', { fwd: 1.25, out: -0.55, elbow: 2.1 }) },
  // Hanging off the right of the scooter after a hit: the left hand on the bars, the left leg hooked over the seat,
  // the right arm and leg flailing in the air, looking up at the saddle.
  hang: {
    'spine.lean': 0.15, 'spine.side': 0.25, 'head.pitch': -0.45, 'head.yaw': 0.35,
    'armL.fwd': 2.35, 'armL.out': 0.55, 'armL.elbow': 0.35, 'armR.fwd': 0.7, 'armR.out': 1.35, 'armR.elbow': 0.5,
    'legL.fwd': 1.25, 'legL.out': 0.95, 'legL.knee': 1.65, 'legR.fwd': 0.15, 'legR.out': 0.35, 'legR.knee': 0.35,
  },
  // Halfway back: the right knee up on the seat, the right hand pulling on it.
  climb: {
    'spine.lean': 0.6, 'head.pitch': -0.2,
    'armR.fwd': 1.3, 'armR.out': -0.15, 'armR.elbow': 1.25, 'legR.fwd': 1.65, 'legR.out': 0.55, 'legR.knee': 2.05,
  },
  // Falling to the ground with the scooter.
  tumble: { ...both('arm', { fwd: 2.2, out: 1.1, elbow: 0.3 }), ...both('leg', { fwd: 0.7, out: 0.55, knee: 0.8 }), 'head.pitch': 0.3 },
  // Lifting the scooter back on its skids: bent over it, both hands on it.
  lift: { 'spine.lean': 1.0, 'head.pitch': 0.3, ...both('arm', { fwd: 1.25, out: 0.1, elbow: 0.25 }), ...both('leg', { fwd: 0.9, knee: 1.2 }) },
  // The leg over the seat.
  swing: { 'spine.lean': 0.5, 'legR.fwd': 0.8, 'legR.out': 1.3, 'legR.knee': 1.2, ...both('arm', { fwd: 1.2, elbow: 0.5 }) },
};

const MIRRORED_SIGN = ['spine.twist', 'spine.side', 'head.yaw'];

/** The same pose for the other side of the body: left and right limbs swapped, twists and leans turned round. */
export function mirrorPose(pose) {
  const out = {};
  for (const [k, v] of Object.entries(pose)) {
    out[k.replace(/^(arm|leg)([LR])/, (_, limb, side) => limb + (side === 'L' ? 'R' : 'L'))] = MIRRORED_SIGN.includes(k) ? -v : v;
  }
  return out;
}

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
