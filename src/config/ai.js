// The bots: difficulty levels and behaviour.
// A part of CONFIG (src/config.js); the same units and rules as there.
export default {
  // ── AI ─────────────────────────────────────────────────────────────────────
  ai: {
    difficulty: 'normal',
    // rocketStart: chances of a perfect start, a good start and a stall at the whistle.
    // Wardens: wardenReach multiplies their catch radius, saveError = metres they misjudge where a shot crosses the goal.
    // Gunners: loadTime / loadSuccess = how long they type a beacon's word and how often they manage, loadQuality = the
    // quality (0..1) of the missiles they load, fireChance = how likely they fire when a rival is in their sights.
    // gear: the parts of their scooters, 'stock', 'random' or the 'preset' of their role (garage.presets).
    levels: {
      easy: {
        reaction: 0.45, speed: 0.88, passQuality: [0.45, 0.8], shotQuality: [0.3, 0.7],
        dodgeChance: 0.15, wardenReach: 0.8, saveError: 6, shoveChance: 0.25, rocketStart: [0.1, 0.35, 0.15],
        loadTime: [2.8, 4.6], loadSuccess: 0.65, loadQuality: [0.3, 0.6], fireChance: 0.3, gear: 'stock',
      },
      normal: {
        reaction: 0.28, speed: 0.95, passQuality: [0.6, 0.92], shotQuality: [0.45, 0.85],
        dodgeChance: 0.35, wardenReach: 1, saveError: 4.5, shoveChance: 0.45, rocketStart: [0.25, 0.4, 0.08],
        loadTime: [2.2, 3.6], loadSuccess: 0.78, loadQuality: [0.45, 0.8], fireChance: 0.45, gear: 'random',
      },
      hard: {
        reaction: 0.16, speed: 1.02, passQuality: [0.75, 1], shotQuality: [0.6, 0.95],
        dodgeChance: 0.6, wardenReach: 1.05, saveError: 4.2, shoveChance: 0.65, rocketStart: [0.45, 0.35, 0.05],
        loadTime: [1.6, 2.8], loadSuccess: 0.9, loadQuality: [0.6, 0.95], fireChance: 0.6, gear: 'preset',
      },
    },
    thinkStart: 0.3,            // seconds: bots make their first decision at a random moment up to this late…
    thinkJitter: [0.8, 1.25],   // …then every reaction time × a random share of this range
    passRange: 55,
    pressers: 1,                // strikers that go after a rival carrier at once (the others mark)…
    flankOffset: 6,             // …coming in this many metres to the side of the carrier…
    ramSide: 0.5,               // …and ramming (shoulder first) only when the hit comes this much from the side (0 behind, 1 square on)
    ramFacing: 0.8,             // other rams only at a rival this much in front of them (1 = straight ahead)
    ramReach: 0.8,              // bots ram only within this share of shove.range
    carrierSpace: 6,            // teammates keep this far from their own carrier
    pressureRadius: 7,
    maxHoldTime: 4.5,
    supportAhead: 16,
    supportSpread: 13,
    supportRise: 2,             // metres over the carrier a supporting teammate flies
    supportArrive: 4,           // metres from his spot a supporter starts braking
    mark: { depth: 0.35, spread: 0.6, arrive: 3 }, // markers sit this share of the way from the carrier to their goal
    secondChaser: 25,           // the second-closest striker chases a loose Comet too when it is this close
    chaseLead: { speed: 30, max: 0.8 }, // bots aim at a loose Comet distance / speed seconds ahead (at most max)
    shotFacing: 0.35,           // carriers only shoot while facing the goal at least this much (1 = straight at it)
    // Carrying the Comet to the shooting spot: this many metres over the goal's middle, within lane × spread of the
    // middle (at most `width` metres off it), boosting while no rival is within `boostClear`.
    carry: { lift: 1, spread: 0.6, width: 10, boostClear: 12 },
    flightArea: 0.88,           // spots bots fly to stay within this share of the flight area…
    flightBand: [5, 34],        // …and between these heights (grow with the pitch like the goals)
    lowFlight: 5,               // below this height bots dive only gently…
    lowDive: 0.3,               // …at this share of the dive they want
    pitchLimits: [-50, 60],     // degrees bots tilt down / up at most
    pullUp: { seconds: 1.1, pitch: 11 }, // this close to hitting the ground they point at least this many degrees up
    hoverThrottle: 0.55,        // throttle hovering roles use to cruise somewhere
    arrive: 3,                  // metres from its goal a bot starts braking (unless a decision says otherwise)…
    arriveRamp: 10,             // …easing off over this many metres before that
    turnBrake: { angle: 92, throttle: -0.4 }, // facing further away than this many degrees, they brake to turn tighter
    boost: { min: 0.25, facing: 29, distance: 18 }, // they boost with this much meter, this well lined up, this far out
    climb: { range: 8, share: 0.5 }, // climb or dive at this share of full lift, full at `range` metres above or below
    walk: { facing: 57, slow: 0.2 }, // on foot: full speed when facing the scooter within this many degrees, else this
    hoverRange: 22,             // a warden this close to his guard spot hovers and sidesteps, facing the play
    personalSpace: 3.5,         // bots keep this far from other riders…
    swerveLead: 0.12,           // …plus this many metres per m/s they close in (fewer head-on crashes)
    wardenSpace: 3,             // …plus this much from a rival warden near his goal (touching him is a foul)
    rimSpace: 2.5,              // …and this far from the goal frames
    avoidRange: 14,             // riders further than this are not worth swerving for
    targetGap: 8,               // spots to support or mark from stay this far in front of the goals
    avoidPush: 3,               // how hard they swerve (per metre too close)
    flairChance: 0.003,         // chance per decision to show off a trick when idle
    maxAimError: 16,            // degrees of error of a bot's throw at quality 0
    shotSpot: 10,               // bots carry the Comet to this many metres outside the crease…
    shotRange: 34,              // …and shoot from anywhere between the crease and this far beyond it
    coverRange: 40,             // a warden further than this from a spot of the goal does not cover it at all
    coverMargin: 10,            // a warden goes for shots crossing the goal plane this close outside the goal
    penaltyAim: [0.8, 2.2],     // seconds bots take aim before a penalty shot
    // Where on the rival goal bots aim: spots as [across, up], shares of the goal's half width and half height. Each is
    // scored by how far it is from the warden (up to coverRange), plus its points × shotZoneWeight, plus up to
    // shotPick metres of luck.
    shotSpots: [[0, 0], [0.45, 0], [-0.45, 0], [0.75, 0], [-0.75, 0], [0.3, 0.55], [-0.3, 0.55], [0.3, -0.55], [-0.3, -0.55]],
    shotZoneWeight: 1.2,
    shotPick: 4,
    // The warden: holds a line `line` metres in front of his goal, following the Comet across it (`follow` of its
    // sideways position, kept `margin` metres inside the edges), and passes after `holdTime` seconds with it.
    warden: {
      line: 6,
      follow: 0.45,
      margin: 3,
      holdTime: 0.8,
      clearOut: [35, 16],       // with nobody to pass to: flies this far out (m) at this height to clear it himself
      shotSpeed: 4,             // m/s towards his goal: a Comet coming faster than this is a shot on the way…
      shotTime: 2.5,            // …if it reaches the goal plane within this many seconds…
      shotPlane: 1.5,           // …measured this far in front of it
      dive: { time: 0.8, side: [2.5, 9], rise: [3, 9] }, // dives this close to the shot, when it is this far to the side or up/down
      chase: 32,                // a loose Comet this close to his goal: he goes for it…
      chaseLead: 0.3,           // …aiming this many seconds ahead
      // Hovering in front of the goal: full throttle forward when the spot is `forward` metres ahead, full sidestep
      // at `side` metres to the side, full climb at `lift` metres; tilts at most `pitch` degrees to face the play.
      hover: { forward: 8, side: 3, lift: 3, pitch: 20 },
    },
    // Gunners: they race a rival gunner to a beacon only when they are at least `beaconMargin` metres closer, fire at
    // rivals up to `missileRange` metres away facing them at least `fireFacing`, and stay `standoff` metres behind them.
    gunner: { beaconMargin: 4, missileRange: 60, fireFacing: 0.8, standoff: 18, escortRise: 4, escortSpread: 0.5, hold: 2 },
    dodge: { range: 10, closing: 5, cooldown: 0.8 }, // a rival missile this close, closing this fast: a barrel roll (dodgeChance)
  },
};
