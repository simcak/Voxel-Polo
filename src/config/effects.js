// The effects: particles, cubes, shock waves, fireworks, flashes and the light trails. A part of CONFIG
// (src/config.js). Sizes in metres, times in seconds, speeds in m/s; `glow` is brightness (above 1 it blooms).
// What happens when is in core/feedback.js (and the bursts of feedback.bursts in look.js).
export default {
  effects: {
    share: { soft: 0.55, glow: 0.45 },  // shares of graphics.maxParticles: dust and smoke / glowing sparks and fire
    fadeIn: 8,                  // a particle fades in over the first 1/fadeIn of its life, then out
    burst: { size: [0.34, 0.08] },      // a burst's particles shrink from → to over their life
    spark: { keep: 0.85, gravity: -14, size: [0.16, 0.04], glow: 2.2 },  // keep: share of the rider's speed they keep
    daze: { life: 0.7, size: [0.16, 0.06], glow: 2 },
    trail: { small: [0.12, 0.35], big: [0.3, 1.1] },                       // puffs grow as they fade
    // Cubes: how many at once, how they tumble (rad/s), fall, bounce off the ground, and how long they shrink away.
    cubes: { count: 400, spin: 9, drag: 0.4, gravity: -14, sway: 3, bounce: 0.35, friction: 0.7, shrink: 0.4 },
    debris: { count: 14, speed: 9, life: 1.6, size: 0.16 },
    // Confetti over a goal: `count` cards of `size` (at most `pool` at once) that sway and fall slowly (`flutter`: extra
    // drag of the air).
    confetti: { pool: 500, count: 220, spread: 12, speed: 7, life: 5, size: [0.32, 0.04, 0.22], flutter: 2.2 },
    rings: { count: 16 },
    // Fireworks: rockets climb at `climb` m/s, burst after `fuse` s (one after another by `stagger`) into `sparks`.
    fireworks: {
      count: 8, climb: 34, fuse: 1.1, stagger: 0.18, gravity: 0.6, tail: '#fff4d6', tailLife: 0.4, tailSize: [0.5, 0.1],
      glow: 2.5, sparks: 60, speed: 14, life: 1.4, fall: -5, drag: 1.2, size: [0.7, 0.15],
      ring: { radius: 12, life: 0.5, glow: 1.5 },
      out: 1.08,                // they start this far out × the flight area, round the stands
    },
    flash: { range: 60, decay: 1.6, intensity: 900, fade: 3 },  // a point light: candela, fading out in 1/fade s
  },

  // Light trails behind the jets of fast riders (strength 0 at cruising speed, 1 at boost; the camera's own rider
  // × `own`) and behind the flying Comet (above `minSpeed`). `points`: how many points a ribbon keeps, a new one every
  // `step` m or `every` s; each lives `life` s.
  lightTrails: {
    points: 24, step: 0.8, every: 0.03, life: 0.45, own: 0.6,
    jets: { width: 0.45, glow: 1.6 },
    comet: { width: 0.8, glow: 2.2, minSpeed: 10 },
  },
};
