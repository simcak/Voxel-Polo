// The balls, beacons and missiles, typed actions and tricks.
// A part of CONFIG (src/config.js); the same units and rules as there.
export default {
  // ── Balls ──────────────────────────────────────────────────────────────────
  balls: {
    comet: {
      radius: 0.45,
      gravity: 5,
      drag: 0.25,               // share of its speed lost per second in the air (more than 0: see rules/shots.js)
      bounce: 0.45,
      roll: 0.85,               // share of its speed along the ground kept at every bounce on it
      throwMin: 20,
      throwMax: 46,
      chargeTime: 0.8,          // seconds to fully charge an aimed throw
      noCatchAfterThrow: 0.35,  // the thrower cannot re-catch immediately
      passHoming: 26,           // m/s² a pass bends towards the teammate it was meant for…
      homingRange: 18,          // …once it is this close to them (0 turns homing off)
      chaseMargin: 22,          // a pass is at least this much faster than a receiver flying away from it
      passDrag: 0.08,           // air drag of a pass on its way to a teammate (a flat, spinning throw)
      passTime: 3,              // seconds a pass keeps bending towards its receiver
      shadow: 0.7,              // size of its blob shadow (m)
      spin: 0.6,                // how fast it tumbles in flight (turns per metre flown)
      glowSpeed: 30,            // m/s at which its seams burn brightest (ballModels.comet)
    },
  },

  // ── Gunners: beacons and missiles ───────────────────────────────────────────
  // Beacons pop up over the pitch. The first gunner to fly into a free one claims it and gets a word to type: typed in
  // time, one missile is loaded onto a rail of his scooter (at most `missiles.max`); too slow or a typo too many and the
  // beacon is gone. Either way it comes back somewhere else after `respawn` seconds.
  beacons: {
    count: 2,                   // beacons over the pitch at the same time
    first: [3, 6],              // seconds after the whistle before each one appears
    respawn: [5, 9],            // seconds before a used beacon comes back somewhere else
    radius: 3.5,                // metres: fly this close to claim it
    height: [10, 40],           // metres up (grows with the pitch like the goals)
    spread: 0.75,               // share of the flight area it may appear in
    creaseGap: 6,               // metres it keeps out of both creases
    apart: 30,                  // metres it keeps from the other beacons
    word: [4, 8],               // letters of the word to type
    claimTimeout: 9,            // seconds the server waits for the typing, then the beacon is lost
    tries: 30,                  // random spots tried for a new beacon (the last one is taken if none is far enough)
    // Looks (m): the glowing core, the ring spinning round it (radius, thickness), the column of light below and above
    // it (radius, height), its opacity, turns per second of the ring, how far and how fast (rad/s) it bobs up and down,
    // how fast (rad/s) a claimed one pulses, and how bright the core and the ring glow.
    look: { core: 0.9, ring: [2.2, 0.18], column: [0.55, 34], opacity: 0.3, spin: 0.8, bob: 0.4, bobSpeed: 2, pulse: 8, glow: [4, 2.5] },
  },
  // A missile chases the rival it was fired at: it aims where he will be when it gets there (at most `maxLead`
  // seconds ahead) and turns on a circle whose radius shrinks with the loading quality (typing accuracy and speed,
  // 0..1) from radius[0] to radius[1] metres, however fast it flies, so a sharp turn shakes off only a poor one. A barrel
  // roll breaks the lock, unless the quality is at least `grip` (null: never): then it comes round again after the roll.
  // It flies at speed[0]..speed[1] (typing speed) and explodes on anything solid, on the ground or after `life` seconds.
  missiles: {
    max: 2,                     // missiles on the rails of one scooter
    speed: [34, 52],
    life: 3.2,
    radius: 0.35,
    hitRadius: 1.6,             // metres: a rival this close is hit
    bubbleReach: 0.8,           // a typing bubble is this much bigger than the rider inside (a missile pops it)
    cooldown: 0.45,             // seconds between two shots
    lockRange: 75,              // metres: rivals further away cannot be locked on
    homing: {
      cone: 14,                 // degrees around the crosshair in which a rival is locked on
      maxLead: 1,
      player: { radius: [12, 3], grip: 0.6 },
      bot: { radius: [150, 90], grip: null },
    },
    // A hit knocks the Comet loose and throws the rider half off the scooter (no stun): at once only `brake` of the
    // speed is left, top speed and boost × slow for slowTime seconds; pushed sideways (m/s, at least `lift` of it
    // upwards, never forwards). A ram is over.
    hit: { slow: 0.5, slowTime: 2.2, brake: 0.35, push: 6, lift: 0.25 },
    // Half thrown off (`stagger`): he hangs off the side of the scooter (tilted `roll` degrees) and climbs back into the
    // saddle on his own in `time` s (× roles.*.spinShare); the player gets there sooner by typing a word of `word`
    // letters (each letter climbs a share of the way, the whole word the rest), bots in ai.levels.*.climbTime. While he
    // hangs there he cannot steer, catch, fire or take a beacon, and a second missile throws him off. A LAN server takes
    // the climb from the player's page no faster than `minTime` s.
    stagger: { time: 4, minTime: 0.8, word: [4, 7], roll: 32 },
    // Thrown off (`knock`): a second hit while he hangs there, or a hit on the Comet carrier (one hand on the Comet)
    // by a missile loaded at `strongPower` or more (typing speed). Rider and scooter fall together (`gravity` m/s²,
    // the scooter tumbling `spin` rad/s) and the scooter lands `slide` m from him: he walks to it and climbs on.
    knock: { strongPower: 0.75, gravity: 26, spin: 7, slide: [0.8, 1.6] },
    cameraFollow: 1.2,          // seconds the camera follows a missile you fired
    trail: 0.35,                // seconds the smoke behind a missile lingers
    alarm: { range: 30, stray: 0.4 }, // the warning grows within this many metres of a missile chasing you (stray: × for one chasing someone else)
    // Looks (m, before graphics.riderScale on the rails): body length and radius, the nose cone, the fins (size,
    // reach out), the flame (radius, length) and how much bigger it is drawn in flight (so it reads from afar).
    look: { length: 0.8, radius: 0.1, nose: 0.24, fin: [0.2, 0.14], flame: [0.1, 0.5], flight: 1.8 },
  },

  // ── Typed actions (pass, shot, loading a missile) ──────────────────────────
  // Type the word (texts: typing.words), then (pass, shot) click a target within the aim window.
  typing: {
    timeLimit: 4.5,             // seconds
    perLetter: 0.18,            // extra seconds per letter
    reactionGrace: 0.3,         // seconds not counted against typing speed
    idealCharsPerSecond: 5,
    slowMo: 1,                  // 1 = time runs on (multiplayer-ready); e.g. 0.3 for single-player slow motion
    bubble: true,               // typing riders are shielded from bumps and rams; a rival missile pops the bubble
    maxAimError: 3,             // degrees of error of a typed pass or shot at quality 0 (typing is precise)
    minPower: 0.6,              // throw power at the slowest typing
    aimWindow: 2,               // seconds to click a target after typing
    aimAssist: 9,               // degrees: the crosshair picks a target this close
    freeAimDistance: 60,        // clicking empty sky aims at a point this far away
    timingPenalty: 0.3,         // accuracy lost when clicking at the very end of the window
    timeoutPenalty: 0.6,        // accuracy multiplier when nobody clicks (auto target)
    angleMin: 0.45,             // accuracy multiplier for a backwards shot (straight ahead = 1)
    gaugeTime: 1.2,             // seconds the power gauge stays on screen
    tiers: [                    // longer passes ask for longer words
      { maxDistance: 22, minLength: 3, maxLength: 5 },
      { maxDistance: 45, minLength: 5, maxLength: 7 },
      { maxDistance: Infinity, minLength: 7, maxLength: 12 },
    ],
    grades: [
      { min: 0.9 },
      { min: 0.7 },
      { min: 0.45 },
      { min: 0 },
    ],
  },

  // ── Tricks ─────────────────────────────────────────────────────────────────
  // Keys of this list are bound in controls.keys (or mapped per role in roles.*.tricks).
  // axis: roll | pitch | yaw | corkscrew. shape: 'spin' (full turn) or 'lean' (out and back by `angle` degrees).
  // shift: metres moved sideways during the trick (dir decides the side). rise: metres up (negative = down).
  // dodge: seconds at the start of the trick in which missiles miss you and bumps are softer (it needs timing).
  // reach: catch radius multiplier. recover: seconds without control after. carry: m/s the rider keeps sliding on along
  // the shift when the trick ends.
  // boost: meter a trick pays × the combo, only at minSpeed or faster (no tricks for boost while hovering). Every paid
  // trick tires you: the pay is × a freshness (1 = rested) that drops by fatigue.cost per trick and comes back at
  // fatigue.recover per second, so a stream of tricks pays less and less.
  tricks: {
    comboWindow: 1.6,
    maxCombo: 5,
    minSpeed: 14,
    fatigue: { cost: 0.35, recover: 0.2 },
    list: {
      rollLeft: { axis: 'roll', dir: -1, duration: 0.5, cooldown: 0.5, boost: 0.07, dodge: 0.25, shift: 5.5 },
      rollRight: { axis: 'roll', dir: 1, duration: 0.5, cooldown: 0.5, boost: 0.07, dodge: 0.25, shift: 5.5 },
      backflip: { axis: 'pitch', dir: 1, duration: 0.9, cooldown: 0.4, boost: 0.16, rise: 3 },
      corkscrew: { axis: 'corkscrew', dir: 1, duration: 0.8, cooldown: 0.5, boost: 0.2 },
      // Warden saves: a quick, long dive along the goal that stretches the catch radius and slides on (carry); a missed
      // one costs a short recovery.
      diveLeft: { axis: 'roll', shape: 'lean', angle: 70, dir: -1, duration: 0.32, cooldown: 0.15, boost: 0, shift: 9, carry: 10, reach: 1.7, recover: 0.15 },
      diveRight: { axis: 'roll', shape: 'lean', angle: 70, dir: 1, duration: 0.32, cooldown: 0.15, boost: 0, shift: 9, carry: 10, reach: 1.7, recover: 0.15 },
      diveUp: { axis: 'pitch', shape: 'lean', angle: 50, dir: 1, duration: 0.32, cooldown: 0.15, boost: 0, rise: 5.5, reach: 1.7, recover: 0.15 },
      diveDown: { axis: 'pitch', shape: 'lean', angle: 50, dir: -1, duration: 0.32, cooldown: 0.15, boost: 0, rise: -5.5, reach: 1.7, recover: 0.15 },
    },
  },
};
