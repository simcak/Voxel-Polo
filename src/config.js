// ─────────────────────────────────────────────────────────────────────────────
//  SKYHOOP · every tunable value of the game lives in this file.
//  Units: metres, seconds, degrees (converted in code). Colours: CSS hex.
//  Tip: change a value, reload the page. Nothing else needs to be touched.
// ─────────────────────────────────────────────────────────────────────────────

export const CONFIG = {
  meta: {
    title: 'SKYHOOP',
    tagline: 'Broom league · 7 vs 7',
  },

  // ── Match rules ────────────────────────────────────────────────────────────
  match: {
    minutes: 6,                 // regular time; afterwards the Glint gets tired and slower
    countdown: 3,               // seconds before the whistle
    goalPoints: 10,
    glintPoints: 150,
    glintSpawnAfter: 90,        // seconds into the match before the Glint appears
    goalCelebration: 2.4,       // seconds of slow motion after a goal
    goalSlowMo: 0.4,
    endCelebration: 3,          // seconds of slow motion after the Glint is caught
    endSlowMo: 0.35,
    kickoffHeight: 16,
  },

  // Exactly two teams. `attacksPositiveX` decides which hoops a team shoots at.
  teams: {
    sunfinch: { name: 'Sunfinch', color: '#f08a38', shade: '#c4652a', light: '#ffd9b0', attacksPositiveX: true },
    tidewing: { name: 'Tidewing', color: '#3a84c9', shade: '#2a619a', light: '#bfe0f7', attacksPositiveX: false },
  },

  // How many riders of each role a team fields.
  lineup: { striker: 3, warden: 1, swatter: 2, tracker: 1 },

  // ── Roles ──────────────────────────────────────────────────────────────────
  // speed/turn multiply the flight values below. catchRadius 0 = cannot hold the Comet.
  roles: {
    striker: {
      name: 'Striker', icon: 'comet',
      blurb: 'Carry the Comet, pass and score through the rival hoops.',
      speed: 1.0, turn: 1.0, catchRadius: 2.4,
    },
    warden: {
      name: 'Warden', icon: 'hoop',
      blurb: 'Guard your three hoops, block shots and start attacks.',
      speed: 0.94, turn: 1.1, catchRadius: 3.4,
    },
    swatter: {
      name: 'Swatter', icon: 'bat',
      blurb: 'Bat the Stingers into rivals and keep your team safe.',
      speed: 0.97, turn: 1.08, catchRadius: 0,
    },
    tracker: {
      name: 'Tracker', icon: 'glint',
      blurb: 'Hunt the Glint. Catching it is worth 150 and ends the match.',
      speed: 1.08, turn: 1.15, catchRadius: 0,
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
    grip: 4.5,                  // how quickly velocity follows the broom (lower = more drift)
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
    boostRegen: 0.035,          // passive refill per second
    minAltitude: 1.2,
    boundsPush: 40,             // acceleration pushing riders back inside the pitch
    stunTime: 1.5,
    knockback: 15,
  },

  // ── Controls ───────────────────────────────────────────────────────────────
  // Key names are KeyboardEvent.code values. Several keys per action are allowed.
  controls: {
    mouseSensitivity: 0.11,     // degrees per mouse pixel
    invertY: false,
    joystickRate: 150,          // deg/s at full deflection when the mouse is not locked
    joystickDeadzone: 0.06,
    keyTurnRate: 110,           // deg/s for the arrow keys
    aimAssist: 7,               // degrees: throws snap to a target this close to the crosshair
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
      typePass: ['KeyT'],       // keyboard alternative to the right mouse button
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
      stealSpeed: 7,            // relative speed needed to knock the Comet loose
      tackleStun: 0.6,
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
      launchSpeed: 46,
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
      jukeCooldown: 1.6,        // …but not again for this long: that is the moment to grab
      visibleFor: [12, 22],     // it shows itself for a while…
      hiddenFor: [6, 12],       // …then vanishes and reappears somewhere else
      wanderEvery: [1.2, 2.6],
      jitter: 5,
      grabRadius: 2.6,
      minAltitude: 4,
      maxAltitude: 44,
      tiredFactor: 0.72,        // speed multiplier after regular time
    },
  },

  // ── Swatter bat ────────────────────────────────────────────────────────────
  bat: {
    reach: 4.8,
    cooldown: 0.7,
    swingTime: 0.25,
    assist: 12,                 // degrees of aim assist towards rivals
  },

  // ── Typing auto-pass ───────────────────────────────────────────────────────
  typing: {
    timeLimit: 4.5,             // real seconds (time slows down while typing)
    perLetter: 0.18,            // extra seconds per letter
    reactionGrace: 0.3,         // seconds not counted against typing speed
    idealCharsPerSecond: 5,
    slowMo: 0.22,
    maxAimError: 16,            // degrees of error at quality 0
    minPower: 0.6,              // power multiplier at quality 0
    swatLockRadius: 7,          // a Stinger this close can be locked for a typed swat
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
  // Each key here must also exist in controls.keys. axis: roll | pitch | yaw | corkscrew.
  tricks: {
    comboWindow: 1.6,
    maxCombo: 5,
    list: {
      rollLeft: { label: 'BARREL ROLL', axis: 'roll', dir: -1, duration: 0.5, cooldown: 0.2, boost: 0.08, dodge: true, lateral: 11 },
      rollRight: { label: 'BARREL ROLL', axis: 'roll', dir: 1, duration: 0.5, cooldown: 0.2, boost: 0.08, dodge: true, lateral: 11 },
      backflip: { label: 'BACKFLIP', axis: 'pitch', dir: 1, duration: 0.9, cooldown: 0.4, boost: 0.16, hop: 7 },
      corkscrew: { label: 'CORKSCREW', axis: 'corkscrew', dir: 1, duration: 0.8, cooldown: 0.3, boost: 0.13 },
    },
  },

  // ── AI ─────────────────────────────────────────────────────────────────────
  ai: {
    difficulty: 'normal',
    levels: {
      easy: {
        name: 'Relaxed',
        reaction: 0.45, speed: 0.88, passQuality: [0.45, 0.8], shotQuality: [0.3, 0.7],
        dodgeChance: 0.15, glintNotice: [10, 20], glintGrabChance: 0.15, batAccuracy: 0.45, wardenReach: 0.8,
      },
      normal: {
        name: 'Pro',
        reaction: 0.28, speed: 0.95, passQuality: [0.6, 0.92], shotQuality: [0.45, 0.85],
        dodgeChance: 0.35, glintNotice: [6, 14], glintGrabChance: 0.22, batAccuracy: 0.6, wardenReach: 1,
      },
      hard: {
        name: 'Legend',
        reaction: 0.16, speed: 1.02, passQuality: [0.75, 1], shotQuality: [0.6, 0.95],
        dodgeChance: 0.6, glintNotice: [5, 11], glintGrabChance: 0.26, batAccuracy: 0.75, wardenReach: 1.15,
      },
    },
    shootRange: 36,
    passRange: 55,
    pressureRadius: 7,
    maxHoldTime: 4.5,
    wardenHoldTime: 0.8,
    supportAhead: 16,
    supportSpread: 13,
    wardenLine: 6,
    flairChance: 0.003,         // chance per decision to show off a trick when idle
    trackerSpeedCap: 0.97,      // AI trackers never get more than this speed factor, so matches last
  },

  // ── Pitch ──────────────────────────────────────────────────────────────────
  pitch: {
    surface: { a: 112, b: 54 },         // grass ellipse half-axes (x, z)
    bounds: { a: 126, b: 64, top: 366 }, // flight area
    hoopX: 92,
    hoopRadius: 3,                      // inner radius that counts as a goal
    hoopTube: 0.28,
    hoops: [
      { z: -11, height: 13 },
      { z: 0, height: 19 },
      { z: 11, height: 13 },
    ],
  },

  // ── Scenery ────────────────────────────────────────────────────────────────
  world: {
    seed: 7,
    groundSize: 2000,
    groundSegments: 110,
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
    maxParticles: 1200,
    shadowOpacity: 0.22,
    riderScale: 1.25,           // visual size of riders (does not change physics)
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
    orbitRadius: 165,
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
    comet: '#e5534b',
    cometSeam: '#fff1dd',
    stinger: '#3c3a4b',
    stingerGlow: '#ff6a55',
    glint: '#ffd23f',
    glintWing: '#ffffff',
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
    feedLength: 4,
    feedLife: 5,
    // {team}, {name}, {other} are replaced at runtime.
    texts: {
      goal: 'GOAL!',
      goalFeed: 'Goal for {team} · {name}',
      pass: 'Pass complete · {name}',
      intercept: 'Intercepted · {name}',
      steal: 'Comet stolen · {name}',
      stingerHit: 'Stung · {name}',
      glintSpawn: 'THE GLINT IS LOOSE!',
      glintCaught: '{name} caught the Glint!',
      go: 'GO!',
      typeShot: 'Type to shoot',
      typePass: 'Type to pass to {name}',
      typeSwat: 'Type to swat at {name}',
      lockPrompt: 'Click the game to steer with the mouse',
      joystickNote: 'Mouse lock is not available here · the cursor steers like a joystick',
      playerName: 'You',
      overtime: 'Overtime · the Glint is tiring',
      fumble: 'FUMBLE',
      kickoffAttack: 'You attack the {other} hoops',
      win: '{team} WIN',
      draw: 'DRAW',
    },
    // Context hints under the role card. {action} and {typePass} become the bound keys.
    hints: {
      stunned: 'Stunned!',
      throw: 'Hold {action} · aimed throw',
      typeShot: '{typePass} · type a SHOT',
      typePass: '{typePass} · type a PASS to {name}',
      steal: 'Ram the carrier to steal the Comet',
      getOpen: 'Get open for a pass',
      catch: 'Fly into the red Comet to catch it',
      swing: '{action} · swing at the Stinger',
      typeSwat: '{typePass} · typed swat',
      findStinger: 'Meet a Stinger and bat it at a rival',
      glintWait: 'The Glint is not out yet · watch the sky',
      glintHidden: 'The Glint vanished · it will reappear soon',
      glintChase: 'Chase the Glint · {distance} m',
      grab: '{action} · GRAB IT!',
    },
    mouseHelp: 'Steer (click the game to lock the mouse)',
    // Rows of the "How to play" panel: [action from controls.keys, description].
    controlHelp: [
      ['forward', 'Speed up'],
      ['back', 'Brake and hover'],
      ['left', 'Slide left'],
      ['right', 'Slide right'],
      ['up', 'Climb'],
      ['down', 'Dive'],
      ['boost', 'Boost (uses the meter)'],
      ['action', 'Throw, swing or grab (also left mouse)'],
      ['typePass', 'Typed pass, shot or swat (also right mouse)'],
      ['rollLeft', 'Barrel roll left · dodges Stingers'],
      ['rollRight', 'Barrel roll right · dodges Stingers'],
      ['backflip', 'Backflip'],
      ['corkscrew', 'Corkscrew'],
      ['pause', 'Pause'],
    ],
  },
};
