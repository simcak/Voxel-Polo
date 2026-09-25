// ─────────────────────────────────────────────────────────────────────────────
//  SKYHOOP · every tunable value of the game lives in this file.
//  Units: metres, seconds, degrees (converted in code). Colours: CSS hex.
//  After a change: `npm run dev` reloads by itself, or run `npm run build` again.
// ─────────────────────────────────────────────────────────────────────────────

export const CONFIG = {
  meta: {
    title: 'SKYHOOP',
    tagline: 'Broom league · 7 vs 7',
  },

  // ── Match flow ─────────────────────────────────────────────────────────────
  match: {
    minutes: 6,                 // regular time; afterwards the Glint gets tired and slower
    maxMinutes: 12,             // hard stop: if nobody has caught the Glint, the score decides
    countdown: 3,               // seconds before the whistle
    glintPoints: 150,
    glintSpawnAfter: 90,        // seconds into the match before the Glint appears
    goalCelebration: 2.4,       // seconds of slow motion after a goal (same for everyone)
    goalSlowMo: 0.4,
    endCelebration: 3,          // seconds of slow motion after the Glint is caught
    endSlowMo: 0.35,
    kickoffHeight: 16,
  },

  // ── Rules ──────────────────────────────────────────────────────────────────
  rules: {
    shootingLine: 32,           // goals only count when thrown from at most this far in front of the hoops
    deniedBounce: 0.5,          // share of speed a too-far shot keeps when it bounces off a hoop
    foul: {
      zoneDepth: 20,            // a Warden this close to his hoops is protected…
      minImpact: 7,             // …from rams (left button) that change his speed by this much (m/s)…
      bumpImpact: 13,           // …and from plain collisions this hard (flying into him)
      benchTime: 5,             // seconds the fouler sits out at the side of the pitch
    },
  },

  // Exactly two teams. `attacksPositiveX` decides which hoops a team shoots at.
  // wardenKit: goalkeepers wear their own colours, like in football.
  teams: {
    sunfinch: {
      name: 'Sunfinch', color: '#f08a38', shade: '#c4652a', light: '#ffd9b0', attacksPositiveX: true,
      wardenKit: { color: '#8a63d2', shade: '#6444a8', light: '#dcccf6' },
    },
    tidewing: {
      name: 'Tidewing', color: '#3a84c9', shade: '#2a619a', light: '#bfe0f7', attacksPositiveX: false,
      wardenKit: { color: '#43ad6c', shade: '#2f834f', light: '#c9efd6' },
    },
  },

  // How many riders of each role a team fields.
  lineup: { striker: 3, warden: 1, swatter: 2, tracker: 1 },

  // ── Roles ──────────────────────────────────────────────────────────────────
  // speed/turn multiply the flight values. catchRadius 0 = cannot hold the Comet.
  // mass matters in collisions. Optional per-role overrides:
  //   idleSpeed (speed with no throttle; 0 = hovers in place), strafe (multiplies flight.strafeSpeed),
  //   boostRegen (meter per second), reverseSpeed (S flies backwards once stopped),
  //   ownHalfOnly (soft wall at the centre line), tricks (trick key → entry in tricks.list).
  roles: {
    striker: {
      name: 'Striker', icon: 'comet',
      blurb: 'Carry the Comet, pass and score from inside the shooting line.',
      speed: 1.0, turn: 1.0, catchRadius: 2.8, mass: 1.0,
    },
    warden: {
      name: 'Warden', icon: 'hoop',
      blurb: 'Hover in front of your hoops, dive to save. Boost refills over time.',
      speed: 0.95, turn: 1.1, catchRadius: 3.4, mass: 1.35,
      idleSpeed: 0, strafe: 1.4, boostRegen: 0.2, reverseSpeed: 11, ownHalfOnly: true,
      tricks: { rollLeft: 'diveLeft', rollRight: 'diveRight', backflip: 'diveUp', corkscrew: 'diveDown' },
    },
    swatter: {
      name: 'Swatter', icon: 'bat',
      blurb: 'Bat the Stingers into rivals and keep your team safe.',
      speed: 0.97, turn: 1.08, catchRadius: 0, mass: 1.2,
    },
    tracker: {
      name: 'Tracker', icon: 'glint',
      blurb: 'Hunt the Glint, reach for it, then type the code to seal the catch.',
      speed: 1.08, turn: 1.15, catchRadius: 0, mass: 0.85,
    },
  },

  // ── Flight model ───────────────────────────────────────────────────────────
  flight: {
    cruiseSpeed: 13,            // no throttle
    maxSpeed: 24,               // throttle held
    boostSpeed: 36,             // boost held (uses the boost meter)
    hoverSpeed: 0,              // brake held
    accel: 18,                  // m/s² towards the target speed
    brake: 30,
    grip: 4.5,                  // how quickly velocity follows the broom (lower = more slide)
    strafeSpeed: 9,
    climbSpeed: 9,
    yawRate: 160,               // max turn rate for AI steering, deg/s
    pitchRate: 120,
    maxPitch: 78,
    bankPerTurn: 0.22,          // visual roll per deg/s of turning
    maxBank: 55,
    strafeBank: 24,
    bob: 0.16,                  // hover bobbing amplitude
    boostDrain: 0.3,            // meter per second while boosting
    boostRegen: 0.035,          // passive refill per second (roles may override)
    minAltitude: 1.2,
    boundsPush: 40,             // acceleration pushing riders back inside the pitch
    stunTime: 1.5,
    knockback: 15,
    stunSink: 3,                // m/s² a stunned rider sinks (touching the ground = falling off)
    recoverTurn: 0.35,          // share of mouse turning left while coasting after a miss or a bump
  },

  // Mario Kart style slide: while turning, hold the slide key (A/D) of the same side.
  // The broom then keeps carving into the turn by itself until you let go of the key.
  drift: {
    minSpeed: 14,               // m/s needed to start a drift…
    holdSpeed: 9,               // …and to keep it going
    minTurnRate: 25,            // deg/s of turning (mouse or arrows) needed to start
    carve: 60,                  // deg/s the broom keeps turning into the drift on its own
    grip: 1.2,                  // grip while drifting (normal flight uses flight.grip)
    sideYaw: 28,                // degrees the broom swings sideways
    stages: [0.5, 1.2, 2.1],    // seconds of drifting to reach spark stage 1, 2, 3
    sparkColors: ['#8fd3ff', '#ffb347', '#d68cff'],
    turboSpeed: [30, 35, 40],   // speed of the mini-turbo per stage
    turboTime: [0.45, 0.7, 1.0],
  },

  // ── Collisions ─────────────────────────────────────────────────────────────
  physics: {
    riderRadius: 1.1,           // collision sphere of a rider
    restitution: 0.45,
    bumpDv: 3,                  // speed change (m/s) a rider must feel to wobble
    knockDv: 7,                 // …to lose the Comet (it is knocked out of the hands)
    stunDv: 24,                 // …to be stunned (a head-on ram or crash)
    knockRecover: 0.35,         // seconds without control after a hard bump
    cometKnockSpeed: 12,
    dodgeFactor: 0.35,          // bumps and rams hit this much softer during a barrel roll
  },

  // Ram a rival: the left mouse button when a rival is under the crosshair and close
  // (and no ball is within reach). A Warden near his hoops is never a ram target: that is a foul.
  shove: {
    range: 10,
    cone: 22,                   // degrees around the crosshair
    speed: 34,
    time: 0.3,
    cooldown: 1.2,
    missRecover: 0.25,          // clumsy moment when the ram hits nothing
  },

  // Reach: stretch out to grab the Comet (strikers, wardens) or the Glint (trackers).
  reach: {
    time: 0.45,
    cooldown: 0.7,
    recover: 0.55,              // after a miss the rider coasts without control
    cometMultiplier: 1.7,       // catch radius multiplier while reaching
    glintRadius: 4.3,           // grab radius while reaching for the Glint
    tryRange: 2.2,              // the left button only reaches when the ball is within this × the reach radius
  },

  // Falling off: a hard landing (or touching the ground while stunned).
  ground: {
    crashSpeed: 16,             // downward speed at touchdown that throws you off the broom
    cushionHeight: 4,           // below this height the broom brakes a dive by itself…
    cushion: 30,                // …with this much upward acceleration (m/s²) right above the grass
    dazeTime: 1.4,
    walkSpeed: 5.5,
    standHeight: 1.05,
    broomSlide: [3, 9],         // how far the broom lands from you (m)
    pickupRadius: 1.5,
    mountTime: 0.7,
    takeoffSpeed: 8,
    warnAltitude: 8,            // HUD warns when diving fast this close to the ground
    benchInvuln: 1.5,           // seconds of Stinger immunity after coming back from the bench
  },

  // ── Controls ───────────────────────────────────────────────────────────────
  // Key names are KeyboardEvent.code values. Several keys per action are allowed.
  controls: {
    mouseSensitivity: 0.11,     // degrees per mouse pixel
    invertY: false,
    joystickRate: 150,          // deg/s at full deflection when the mouse is not locked
    joystickDeadzone: 0.06,
    keyTurnRate: 110,           // deg/s for the arrow keys
    aimAssist: 7,               // degrees: aimed throws snap to a target this close to the crosshair
    // Look around without changing course: hold one of these mouse buttons (0 left, 1 middle, 2 right)
    // or the freeLook key. ctrlClickLook: Ctrl/⌘ + left click also counts (Mac trackpads).
    freeLookButtons: [2, 1],
    ctrlClickLook: true,
    joystickLook: { yaw: 160, pitch: 65 }, // degrees of look per full cursor sweep when the mouse is not locked
    keys: {
      forward: ['KeyW'],
      back: ['KeyS'],
      left: ['KeyA'],
      right: ['KeyD'],
      up: ['Space'],
      down: ['KeyC', 'KeyX'],
      boost: ['ShiftLeft', 'ShiftRight'],
      turnLeft: ['ArrowLeft'],
      turnRight: ['ArrowRight'],
      pitchUp: ['ArrowUp'],
      pitchDown: ['ArrowDown'],
      action: ['KeyJ'],         // keyboard alternative to the left mouse button
      typePass: ['KeyT'],       // typed pass, shot or swat
      freeLook: ['KeyV'],       // keyboard alternative to the free-look mouse button
      rollLeft: ['KeyQ'],
      rollRight: ['KeyE'],
      backflip: ['KeyR'],
      corkscrew: ['KeyF'],
      pause: ['KeyP', 'Escape'],
    },
  },

  // ── Balls ──────────────────────────────────────────────────────────────────
  balls: {
    comet: {
      radius: 0.45,
      gravity: 5,
      drag: 0.25,
      bounce: 0.45,
      throwMin: 20,
      throwMax: 46,
      chargeTime: 0.8,          // seconds to fully charge an aimed throw
      noCatchAfterThrow: 0.35,  // the thrower cannot re-catch immediately
      passHoming: 26,           // m/s² a pass bends towards the teammate it was meant for…
      homingRange: 18,          // …once it is this close to them (0 turns homing off)
      chaseMargin: 22,          // a pass is at least this much faster than a receiver flying away from it
      passDrag: 0.08,           // air drag of a pass on its way to a teammate (a flat, spinning throw)
    },
    stinger: {
      count: 2,
      radius: 0.5,
      speed: 25,                // a touch faster than full throttle: boost, roll or get help
      lungeRadius: 9,           // close to its target it lunges…
      lungeSpeed: 34,           // …so a well-timed barrel roll is the best escape
      accel: 22,
      hitRadius: 1.4,
      restAfterHit: 1.4,        // seconds a Stinger drifts after hitting someone
      retargetEvery: [4, 7],
      launchSpeed: 46,          // speed of a normal bat swing
      launchTime: 1.3,
      ignoreAfterHit: 1.8,      // seconds a Stinger leaves its last victim alone
      maxTargetRange: 90,
      bias: { player: 4, holder: 2.4, tracker: 1.6, swatter: 0.5 }, // who they prefer to hunt
    },
    glint: {
      radius: 0.2,
      cruiseSpeed: 16,
      burstSpeed: 34,           // faster than a tracker at full throttle, slower than boost
      accel: 42,
      fleeRadius: 16,
      burstTime: 5,             // seconds of stamina for dodging bursts
      staminaRegen: 0.35,
      jukeRadius: 5,            // a tracker this close makes it dart sideways…
      jukeCooldown: 1.6,        // …but not again for this long: that is the moment to reach
      visibleFor: [12, 22],     // it shows itself for a while…
      hiddenFor: [6, 12],       // …then vanishes and reappears somewhere else
      wanderEvery: [1.2, 2.6],
      jitter: 5,
      grabRadius: 2.6,          // grab radius without reaching
      minAltitude: 4,
      maxAltitude: 44,
      tiredFactor: 0.72,        // speed multiplier after regular time
    },
  },

  // After catching the Glint the tracker must type one line of code. Any typo: it escapes.
  glintFinale: {
    baseTime: 3,                // seconds, plus perChar for every character
    perChar: 0.2,
    escapeSpeed: 30,
    hideAfterEscape: 3,         // seconds it stays invisible after escaping
    lines: [
      'write(1, &c, 1);',
      'int main(int ac, char **av)',
      'pid_t pid = fork();',
      'printf("%d\\n", n);',
      'char *s = malloc(n + 1);',
      'free(ptr);',
      'return (0);',
      'ft_putchar(c);',
      'if (!s) return (NULL);',
      'while (s[i]) i++;',
      'close(fd);',
      'int fd = open(path, O_RDONLY);',
      'exit(EXIT_FAILURE);',
      'waitpid(pid, &status, 0);',
      'dup2(fd[1], 1);',
      'execve(path, av, envp);',
      'kill(pid, SIGUSR1);',
      'signal(SIGINT, handler);',
      'usleep(100);',
      'std::cout << n;',
      'print(len(s))',
      'def main():',
    ],
  },

  // ── Swatter bat ────────────────────────────────────────────────────────────
  bat: {
    reach: 4.8,
    cooldown: 0.7,
    swingTime: 0.25,
    assist: 9,                  // degrees of aim assist towards rivals
    powerMin: 30,               // launch speed of a typed swat typed slowly…
    powerMax: 54,               // …and typed fast
    cameraFollow: 1.4,          // seconds the camera follows a Stinger you batted
  },

  // ── Typed actions (pass, shot, swat) ───────────────────────────────────────
  // Type the word, then click a target within the aim window.
  typing: {
    timeLimit: 4.5,             // seconds
    perLetter: 0.18,            // extra seconds per letter
    reactionGrace: 0.3,         // seconds not counted against typing speed
    idealCharsPerSecond: 5,
    slowMo: 1,                  // 1 = time runs on (multiplayer-ready); e.g. 0.3 for single-player slow motion
    bubble: true,               // typing riders are shielded; only a rival swatter's Stinger pops the bubble
    maxAimError: 16,            // degrees of error at quality 0
    minPower: 0.6,              // throw power at the slowest typing
    swatLockRadius: 7,          // a Stinger this close can be locked for a typed swat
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
      { min: 0.9, label: 'PERFECT' },
      { min: 0.7, label: 'GREAT' },
      { min: 0.45, label: 'GOOD' },
      { min: 0, label: 'SLOPPY' },
    ],
    words: [
      'sky', 'wind', 'dive', 'hoop', 'gust', 'soar', 'loop', 'zoom', 'wing', 'dash', 'fly', 'arc',
      'swoop', 'broom', 'comet', 'glide', 'orbit', 'swift', 'drift', 'cloud', 'flare', 'spark', 'rally', 'score',
      'falcon', 'breeze', 'meteor', 'sprint', 'zephyr', 'aerial', 'flight', 'glider', 'launch', 'rocket',
      'updraft', 'skyward', 'thunder', 'cyclone', 'soaring', 'feather', 'horizon', 'sunbeam', 'tornado',
      'tailwind', 'lightning', 'crosswind', 'hurricane', 'windswept', 'stargazer', 'afterburner', 'stratosphere',
    ],
  },

  // ── Tricks ─────────────────────────────────────────────────────────────────
  // Keys of this list are bound in controls.keys (or mapped per role in roles.*.tricks).
  // axis: roll | pitch | yaw | corkscrew. shape: 'spin' (full turn) or 'lean' (out and back by `angle` degrees).
  // shift: metres moved sideways during the trick (dir decides the side). rise: metres up (negative = down).
  // dodge: Stingers miss you and bumps are softer. reach: catch radius multiplier. recover: seconds without control after.
  tricks: {
    comboWindow: 1.6,
    maxCombo: 5,
    list: {
      rollLeft: { label: 'BARREL ROLL', axis: 'roll', dir: -1, duration: 0.5, cooldown: 0.2, boost: 0.08, dodge: true, shift: 4.5 },
      rollRight: { label: 'BARREL ROLL', axis: 'roll', dir: 1, duration: 0.5, cooldown: 0.2, boost: 0.08, dodge: true, shift: 4.5 },
      backflip: { label: 'BACKFLIP', axis: 'pitch', dir: 1, duration: 0.9, cooldown: 0.4, boost: 0.16, rise: 3 },
      corkscrew: { label: 'CORKSCREW', axis: 'corkscrew', dir: 1, duration: 0.8, cooldown: 0.3, boost: 0.13 },
      // Warden saves: a quick dive that stretches the catch radius, then a short recovery.
      diveLeft: { label: 'DIVE', axis: 'roll', shape: 'lean', angle: 70, dir: -1, duration: 0.4, cooldown: 0.45, boost: 0, shift: 6.5, reach: 1.8, recover: 0.3 },
      diveRight: { label: 'DIVE', axis: 'roll', shape: 'lean', angle: 70, dir: 1, duration: 0.4, cooldown: 0.45, boost: 0, shift: 6.5, reach: 1.8, recover: 0.3 },
      diveUp: { label: 'LEAP', axis: 'pitch', shape: 'lean', angle: 50, dir: 1, duration: 0.4, cooldown: 0.45, boost: 0, rise: 5.5, reach: 1.8, recover: 0.3 },
      diveDown: { label: 'DROP', axis: 'pitch', shape: 'lean', angle: 50, dir: -1, duration: 0.4, cooldown: 0.45, boost: 0, rise: -5.5, reach: 1.8, recover: 0.3 },
    },
  },

  // ── AI ─────────────────────────────────────────────────────────────────────
  ai: {
    difficulty: 'normal',
    levels: {
      easy: {
        name: 'Relaxed',
        reaction: 0.45, speed: 0.88, passQuality: [0.45, 0.8], shotQuality: [0.3, 0.7],
        dodgeChance: 0.15, glintNotice: [10, 20], glintGrabChance: 0.1, batAccuracy: 0.4, wardenReach: 0.8,
        shoveChance: 0.25, codeSuccess: 0.7, codeTime: [3, 6],
      },
      normal: {
        name: 'Pro',
        reaction: 0.28, speed: 0.95, passQuality: [0.6, 0.92], shotQuality: [0.45, 0.85],
        dodgeChance: 0.35, glintNotice: [6, 14], glintGrabChance: 0.12, batAccuracy: 0.5, wardenReach: 1,
        shoveChance: 0.45, codeSuccess: 0.78, codeTime: [2.5, 5],
      },
      hard: {
        name: 'Legend',
        reaction: 0.16, speed: 1.02, passQuality: [0.75, 1], shotQuality: [0.6, 0.95],
        dodgeChance: 0.6, glintNotice: [7, 14], glintGrabChance: 0.12, batAccuracy: 0.65, wardenReach: 1.15,
        shoveChance: 0.65, codeSuccess: 0.88, codeTime: [2, 4],
      },
    },
    passRange: 55,
    pressureRadius: 7,
    maxHoldTime: 4.5,
    wardenHoldTime: 0.8,
    supportAhead: 16,
    supportSpread: 13,
    wardenLine: 6,
    hoverRange: 22,             // a warden this close to his guard spot hovers and sidesteps, facing the play
    personalSpace: 3.5,         // bots keep this far from other riders…
    swerveLead: 0.12,           // …plus this many metres per m/s they close in (fewer head-on crashes)
    flairChance: 0.003,         // chance per decision to show off a trick when idle
    trackerSpeedCap: 0.97,      // AI trackers never get more than this speed factor, so matches last
  },

  // ── Pitch ──────────────────────────────────────────────────────────────────
  pitch: {
    surface: { a: 112, b: 54 },         // grass ellipse half-axes (x, z) at scale 1
    bounds: { a: 126, b: 64, top: 66 }, // flight area at scale 1
    hoopX: 92,                          // distance of the hoops from the centre line at scale 1
    hoopTube: 0.28,
    // radius = inner radius that counts as a goal; the middle hoop is bigger and worth less.
    hoops: [
      { z: -11, height: 13, radius: 3, points: 10 },
      { z: 0, height: 19, radius: 3.6, points: 7 },
      { z: 11, height: 13, radius: 3, points: 10 },
    ],
    // Pitch sizes offered in the menu. scale multiplies the grass, the flight area and the stands.
    sizes: [
      { id: 'small', name: 'Small', scale: 0.85 },
      { id: 'standard', name: 'Standard', scale: 1 },
      { id: 'large', name: 'Large', scale: 1.3 },
      { id: 'huge', name: 'Huge', scale: 1.6 },
    ],
    defaultSize: 'standard',
    // How the (same-sized) hoops follow a bigger pitch. 1 = like the pitch, 0 = not at all.
    hoopHeightFollow: 1,        // heights and the ceiling
    hoopDistanceFollow: 0.7,    // distance from the centre line: goals end up relatively closer
    hoopSpacingFollow: 0.5,     // gap between the three hoops of one goal
  },

  // ── Scenery (sizes at pitch scale 1; they grow with the pitch) ─────────────
  world: {
    seed: 7,
    groundSize: 2400,
    groundSegments: 120,
    hills: { amplitude: 26, scale: 0.011 },
    stands: { towers: 18, a: 142, b: 80, height: 13, crowdRows: 3, crowdCols: 7 },
    trees: { count: 320, minRadius: 175, maxRadius: 520 },
    lake: { x: 70, z: 250, rx: 95, rz: 48 },
    mountains: { count: 22, minRadius: 680, maxRadius: 820, minHeight: 110, maxHeight: 230 },
    clouds: { count: 30, minY: 85, maxY: 140, spread: 650, drift: 1.4 },
    pollen: 160,
  },

  // ── Graphics ───────────────────────────────────────────────────────────────
  graphics: {
    pixelSize: 3,               // 1 = full resolution, higher = chunkier pixels
    fov: 68,
    fovBoost: 16,               // extra FOV at full boost speed
    near: 0.3,
    far: 1500,
    fogNear: 160,
    fogFar: 1050,
    speedLines: 70,
    maxParticles: 1400,
    shadowOpacity: 0.22,
    riderScale: 1.25,           // visual size of riders (does not change physics)
    playerMarker: 0.045,        // size of the arrow above your own rider (0 hides it)
    bubbleOpacity: 0.32,
  },

  // Rider animation timing (poses themselves live in src/render/riderPoses.js).
  animation: {
    blend: 12,                  // how fast joints follow a new pose
    throw: 0.35,
    catch: 0.3,
    shove: 0.4,
    walkCycle: 0.55,            // seconds per step pair
    cheer: 2.5,
  },

  camera: {
    distance: 7,
    height: 2.8,
    lookAhead: 10,
    lookHeight: 1.6,            // aim point above the rider, keeps the crosshair clear of them
    followSharpness: 10,
    lookSharpness: 14,
    pitchFollow: 0.55,
    shakeDecay: 5,
    freeLookReturn: 5,          // how fast the view swings back after free look
    freeLookMaxPitch: 70,
    trackSharpness: 7,          // how fast the view turns towards a batted Stinger
    walkDistance: 6,            // camera distance while on foot
    walkHeight: 2.6,
    orbitRadius: 165,           // menu fly-around (scaled with the pitch)
    orbitHeight: 62,
    orbitSpeed: 0.035,
  },

  // Light, pastel pixel-art palette. HUD colours are read from here too.
  palette: {
    skyTop: '#8fcdf2',
    skyHorizon: '#fff4de',
    fog: '#f7f0df',
    sun: '#fff6c9',
    hemiSky: '#d9efff',
    hemiGround: '#b7d98f',
    grass: '#a4d77c',
    grassHigh: '#cfe7a3',
    grassDark: '#8cc86a',
    pitch: '#93d06f',
    pitchStripe: '#86c563',
    pitchLine: '#fff8e6',
    sand: '#f2dfae',
    water: '#8fd4ea',
    waterLight: '#c6ecf7',
    wood: '#b98a5a',
    woodDark: '#8a6440',
    bristle: '#e8c77e',
    stand: '#fffaf0',
    standShade: '#eadfc9',
    hoop: '#f5c95c',
    hoopBlocked: '#e5534b',
    leaf: '#72c26f',
    leafDark: '#5aa962',
    pine: '#4f9d6b',
    trunk: '#9a6b47',
    mountain: '#b8c5e6',
    snow: '#ffffff',
    cloud: '#ffffff',
    cloudShade: '#e4eef9',
    skin: ['#f5cba7', '#e0a57c', '#b5774f', '#f8dcc2'],
    hair: ['#4b3527', '#e3b35f', '#2d2b32', '#c65a30', '#f1e1c0'],
    pants: '#4d4a63',
    boots: '#3b3347',
    comet: '#e5534b',
    cometSeam: '#fff1dd',
    stinger: '#3c3a4b',
    stingerGlow: '#ff6a55',
    glint: '#ffd23f',
    glintWing: '#ffffff',
    bubble: '#bfe6ff',
    marker: '#fffaf0',
    shadow: '#1d2b3a',
    pollen: '#fffbe6',
    // HUD
    ink: '#2b2a3a',
    inkSoft: '#5d5a73',
    paper: '#fffaf0',
    paperShade: '#efe3cc',
    accent: '#f2b33d',
    danger: '#e5534b',
  },

  audio: {
    volume: 0.6,
    wind: 0.28,
    buzz: 0.2,
  },

  ui: {
    fontDisplay: "'Silkscreen', 'Courier New', monospace",
    fontBody: "'Pixelify Sans', 'Trebuchet MS', sans-serif",
    fontCode: "'VT323', 'Courier New', monospace",
    feedLength: 4,
    feedLife: 5,
    // {team}, {name}, {other} are replaced at runtime.
    texts: {
      goal: 'GOAL!',
      goalFeed: '+{points} for {team} · {name}',
      pass: 'Pass complete · {name}',
      intercept: 'Intercepted · {name}',
      knock: 'Knocked loose · {name}',
      stingerHit: 'Stung · {name}',
      fell: 'Fell off the broom · {name}',
      foul: 'FOUL!',
      foulFeed: 'Foul by {name} · {team} get the Comet',
      denied: 'TOO FAR!',
      turbo: 'MINI-TURBO',
      glintSpawn: 'THE GLINT IS LOOSE!',
      glintCaught: '{name} caught the Glint!',
      timeUp: 'Time is up · the score decides',
      glintEscaped: 'The Glint slipped away!',
      codeTitle: 'Seal the catch · type the code',
      go: 'GO!',
      typeShot: 'Type to shoot',
      typePass: 'Type to pass to {name}',
      typeSwat: 'Type to swat at {name}',
      aimPrompt: 'Click your target',
      power: 'Power',
      lockPrompt: 'Click the game to steer with the mouse',
      joystickNote: 'Mouse lock is not available here · the cursor steers like a joystick',
      pullUp: 'PULL UP!',
      outside: 'Out of bounds · turn back',
      halfLine: 'Wardens stay in their own half',
      look: 'LOOK',
      playerName: 'You',
      overtime: 'Overtime · the Glint is tiring',
      fumble: 'FUMBLE',
      kickoffAttack: 'You attack the {other} hoops',
      win: '{team} WIN',
      draw: 'DRAW',
      needComet: 'You need the Comet to pass or shoot',
      needStinger: 'No Stinger close enough · get within {meters} m',
      benched: 'Back in the game!',
    },
    // What the left mouse button does right now, shown under the crosshair.
    actions: {
      throw: 'THROW',
      charge: 'RELEASE TO THROW',
      reach: 'REACH',
      grab: 'GRAB',
      swing: 'SWING',
      ram: 'RAM {name}',
      pick: 'CLICK TARGET',
    },
    // Context hints under the role card. {action}, {typePass}, {look} and {dives} become the bound keys.
    hints: {
      stunned: 'Stunned!',
      fallen: 'Fell off! Walk to your broom · W A S D + mouse',
      mount: 'Climbing back on…',
      bench: 'Sent off for a foul · back in {seconds} s',
      throw: 'Hold {action}, release · aimed throw',
      typeShot: '{typePass} · type a SHOT',
      typePass: '{typePass} · type a PASS',
      tooFar: 'Too far to score · get inside the line or pass',
      shove: '{action} · ram {name}',
      protectedWarden: 'Their Warden is near his hoops · ramming him is a foul',
      reach: '{action} · reach for the Comet',
      getOpen: 'Get open for a pass',
      catch: 'Fly into the red Comet to catch it',
      swing: '{action} · swing at the Stinger',
      typeSwat: '{typePass} · typed swat',
      findStinger: 'Meet a Stinger and bat it at a rival',
      glintWait: 'The Glint is not out yet · watch the sky',
      glintHidden: 'The Glint vanished · it will reappear soon',
      glintChase: 'Chase the Glint · {distance} m',
      grab: '{action} · REACH FOR IT!',
      dives: '{dives} · dive to save',
      warden: 'You hover · W forward · S back · A D sidestep',
      drift: 'Turning? Hold A or D into the turn to drift',
      look: 'Hold {look} to look around',
    },
    // Rows of the controls table: [action from controls.keys or 'mouse:left' / 'mouse:right' / 'mouse:move', description].
    controlHelp: [
      ['mouse:move', 'Steer (click the game to lock the mouse)'],
      ['mouse:left', 'Throw (hold, release) · catch · swing · ram · click a target'],
      ['mouse:right', 'Hold to look around without changing course (Ctrl + click works too)'],
      ['forward', 'Speed up'],
      ['back', 'Brake and hover (Warden: fly backwards)'],
      ['left', 'Sidestep left · hold it in a left turn to drift'],
      ['right', 'Sidestep right · hold it in a right turn to drift'],
      ['up', 'Climb'],
      ['down', 'Dive'],
      ['boost', 'Boost (uses the meter)'],
      ['action', 'Same as the left mouse button'],
      ['typePass', 'Typed pass, shot or swat, then click a target'],
      ['freeLook', 'Look around (same as the right mouse button)'],
      ['rollLeft', 'Barrel roll left · dodges Stingers and rams (Warden: dive)'],
      ['rollRight', 'Barrel roll right · dodges Stingers and rams (Warden: dive)'],
      ['backflip', 'Backflip (Warden: leap up)'],
      ['corkscrew', 'Corkscrew (Warden: drop down)'],
      ['pause', 'Pause'],
    ],
  },
};
