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
    // Rocket start, like in Mario Kart: hold W (throttle) just as the "1" appears and keep holding.
    // Times are seconds before GO when the throttle went down.
    rocketStart: {
      perfect: [1.05, 0.55],    // pressed in this window: the big turbo
      good: [1.3, 0.2],         // a bit early or late: a small turbo
      stallBefore: 1.3,         // held down earlier than this: the broom splutters
      turboSpeed: [40, 32],     // perfect, good
      turboTime: [1.4, 0.8],
      stallTime: 1.2,
    },
  },

  // ── Rules ──────────────────────────────────────────────────────────────────
  rules: {
    // The crease: shallow water in front of (and behind) each goal. Goals only count when thrown from outside it,
    // carrying the Comet through a target never counts, and the Warden inside his crease is protected.
    creaseDepth: 16,            // metres from the targets out into the pitch
    deniedBounce: 0.5,          // share of speed a shot from inside the crease keeps when it bounces off a target
    foul: {
      minImpact: 7,             // a protected Warden is fouled by rams (left button) that change his speed this much (m/s)…
      bumpImpact: 13,           // …and from plain collisions this hard (flying into him)
      benchTime: 5,             // seconds the fouler sits out at the side of the pitch
    },
    // After a foul the fouled team gets a penalty shot: one shooter alone against the rival Warden,
    // everyone else stands still at their kickoff spots and the clock stops.
    penalty: {
      distance: 10,             // metres outside the rival crease where the shooter hovers
      height: 15,               // metres up (grows with the pitch like the targets)
      setup: 1.6,               // seconds everyone stands still before the shooter may throw
      time: 7,                  // seconds to take the shot, then the Comet goes to the Warden
      after: 2.5,               // seconds after the throw before play goes on (unless it scored or was caught)
    },
  },

  // The league: a match picks two teams (in the menu: your team and the rival team).
  // crest: pixel badge from src/ui/icons.js. wardenKit: wardens wear their own colours, like goalies in football.
  teams: {
    supernova: {
      name: 'Supernova', crest: 'supernova', color: '#d22f2f', shade: '#9e1c21', light: '#ffd0c4',
      wardenKit: { color: '#5d2d8c', shade: '#421e66', light: '#dccaf1' },
    },
    eclipse: {
      name: 'Eclipse', crest: 'eclipse', color: '#f5b12a', shade: '#c2841b', light: '#fff0c4',
      wardenKit: { color: '#1f3f99', shade: '#152c6d', light: '#c9d6ff' },
    },
    aurora: {
      name: 'Aurora', crest: 'aurora', color: '#2f8f78', shade: '#1f6655', light: '#c4efe2',
      wardenKit: { color: '#e070a8', shade: '#b24c83', light: '#ffd6ea' },
    },
    bocal: {
      name: 'Bocal', crest: 'bocal', color: '#3aa7e0', shade: '#2477ab', light: '#cdefff',
      wardenKit: { color: '#ff8a1e', shade: '#cc6614', light: '#ffe0c2' },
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
      blurb: 'Carry the Comet, pass and score from outside the shallow water.',
      speed: 1.0, turn: 1.0, catchRadius: 2.8, mass: 1.0,
    },
    warden: {
      name: 'Warden', icon: 'hoop',
      blurb: 'Hover in front of your targets, dive to save. Boost refills over time.',
      speed: 0.95, turn: 1.1, catchRadius: 3.4, mass: 1.35,
      idleSpeed: 0, strafe: 1.4, boostRegen: 0.2, reverseSpeed: 11, ownHalfOnly: true,
      holdTime: 7,              // seconds of protected throw-out after catching the Comet, then it is passed for him
      tricks: { rollLeft: 'diveLeft', rollRight: 'diveRight', backflip: 'diveUp', corkscrew: 'diveDown' },
    },
    swatter: {
      name: 'Swatter', icon: 'stinger',
      blurb: 'Catch the Stingers at the right moment, tame them by typing and throw them at rivals.',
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
    knockRecover: 0.35,         // seconds without control after a hard bump…
    bumpRecover: 0.12,          // …and after a light one
    cometKnockSpeed: 12,
    dodgeFactor: 0.35,          // bumps and rams hit this much softer during a barrel roll
  },

  // Ram a rival: the left mouse button when a rival is under the crosshair and close
  // (and no ball is within reach). A Warden near his targets is never a ram target: that is a foul.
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
    waterWalk: 0.55,            // walking speed multiplier in the shallow water of the crease
    splash: 6,                  // splashes per second while wading
    standHeight: 1.05,
    lieHeight: 0.35,            // height of a rider lying on the ground after a fall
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
    // Look around without changing course: hold the freeLook key (V). Mouse buttons can be added here
    // (0 left, 1 middle, 2 right); ctrlClickLook makes Ctrl/⌘ + left click count as the first of them.
    freeLookButtons: [],
    ctrlClickLook: false,
    passAssist: 14,             // degrees: a teammate this close to the crosshair gets an assisted pass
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
      typePass: ['KeyT'],       // typed pass or shot
      freeLook: ['KeyV'],       // hold to look around (see freeLookButtons)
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
      bubbleReach: 0.8,         // a typing bubble is this much bigger than the rider inside
      restAfterHit: 1.4,        // seconds a Stinger drifts after hitting someone
      retargetEvery: [4, 7],
      launchTime: 1.3,          // seconds a thrown Stinger without a target flies straight (only hurting rivals)
      ignoreAfterHit: 1.8,      // seconds a Stinger leaves its last victim alone
      liftOnHit: 0.25,          // a hit knocks the rider away and at least this much upwards (share of the push)
      maxTargetRange: 90,
      bias: { player: 4, holder: 2.4, tracker: 1.6, swatter: 1 }, // who they prefer to hunt (they go for everyone)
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
    baseTime: 3.5,              // seconds, plus perChar for every character
    perChar: 0.28,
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

  // ── Swatter: catch a Stinger, tame it by typing, throw it at a rival ───────
  // The left button (or J) raises the hands for `window` seconds. A Stinger that comes within `radius`
  // of a swatter with raised hands, from the front (within `cone` degrees), is caught instead of stinging.
  // Click `ideal` seconds before it arrives for a perfect catch; `tolerance` seconds off it drops to `floor`.
  // Then type the word to tame it (too slow: it breaks free and stings) and click the rival to throw it at.
  // How true it flies: catch timing × typing quality × click timing; how fast: typing speed.
  stingerCatch: {
    window: 0.45,
    radius: 2.6,
    cone: 110,
    ideal: 0.2,
    tolerance: 0.3,
    floor: 0.3,
    cooldown: 0.8,              // seconds before the hands can go up again
    missRecover: 0.35,          // the hands came down empty: a clumsy moment without control
    cue: 1.2,                   // seconds before contact a timing ring shows around an incoming Stinger
    cueRange: 45,               // metres: further Stingers get no ring
    powerMin: 30,               // throw speed (and chase speed) when tamed slowly…
    powerMax: 54,               // …and fast
    wriggle: 8,                 // m/s a Stinger darts off when its holder is interrupted
    cameraFollow: 1.4,          // seconds the camera follows a Stinger you threw
    // A thrown Stinger chases its rival for a while, turning at most this many degrees per second,
    // so a sharp turn can shake it off; a barrel roll breaks the lock for good.
    homing: {
      time: 2.4,                // seconds it hunts before it becomes a normal Stinger again
      cone: 16,                 // degrees around your aim in which a rival becomes the target
      lead: 0.3,                // seconds it aims ahead of the target
      botTurn: 60,              // thrown by a bot
      typedTurn: 80,            // target picked for you (nobody clicked)
      clickedTurn: 150,         // you clicked the rival: a guided missile
    },
  },

  // ── Typed actions (pass, shot, taming a Stinger) ───────────────────────────
  // Type the word, then click a target within the aim window.
  typing: {
    timeLimit: 4.5,             // seconds
    perLetter: 0.18,            // extra seconds per letter
    reactionGrace: 0.3,         // seconds not counted against typing speed
    idealCharsPerSecond: 5,
    slowMo: 1,                  // 1 = time runs on (multiplayer-ready); e.g. 0.3 for single-player slow motion
    bubble: true,               // typing riders are shielded; only a Stinger thrown by a rival pops the bubble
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
      rollLeft: { label: 'BARREL ROLL', axis: 'roll', dir: -1, duration: 0.5, cooldown: 0.1, boost: 0.07, dodge: true, shift: 5.5 },
      rollRight: { label: 'BARREL ROLL', axis: 'roll', dir: 1, duration: 0.5, cooldown: 0.1, boost: 0.07, dodge: true, shift: 5.5 },
      backflip: { label: 'BACKFLIP', axis: 'pitch', dir: 1, duration: 0.9, cooldown: 0.4, boost: 0.16, rise: 3 },
      corkscrew: { label: 'CORKSCREW', axis: 'corkscrew', dir: 1, duration: 0.8, cooldown: 0.5, boost: 0.2 },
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
    // rocketStart: chances of a perfect start, a good start and a stall at the whistle.
    // Swatters: catchError = seconds their catch timing is off by at most, tameTime / tameSuccess = how long
    // they need to tame a caught Stinger and how often they manage, stingerThrow = accuracy of their throw.
    levels: {
      easy: {
        name: 'Relaxed',
        reaction: 0.45, speed: 0.88, passQuality: [0.45, 0.8], shotQuality: [0.3, 0.7],
        dodgeChance: 0.15, glintNotice: [10, 20], glintGrabChance: 0.1, wardenReach: 0.8,
        catchError: 0.22, tameTime: [2.5, 4.5], tameSuccess: 0.65, stingerThrow: [0.3, 0.6],
        shoveChance: 0.25, codeSuccess: 0.7, codeTime: [3, 6], rocketStart: [0.1, 0.35, 0.15],
      },
      normal: {
        name: 'Pro',
        reaction: 0.28, speed: 0.95, passQuality: [0.6, 0.92], shotQuality: [0.45, 0.85],
        dodgeChance: 0.35, glintNotice: [6, 14], glintGrabChance: 0.12, wardenReach: 1,
        catchError: 0.13, tameTime: [2, 3.5], tameSuccess: 0.78, stingerThrow: [0.45, 0.8],
        shoveChance: 0.45, codeSuccess: 0.78, codeTime: [2.5, 5], rocketStart: [0.25, 0.4, 0.08],
      },
      hard: {
        name: 'Legend',
        reaction: 0.16, speed: 1.02, passQuality: [0.75, 1], shotQuality: [0.6, 0.95],
        dodgeChance: 0.6, glintNotice: [7, 14], glintGrabChance: 0.12, wardenReach: 1.15,
        catchError: 0.07, tameTime: [1.4, 2.6], tameSuccess: 0.9, stingerThrow: [0.6, 0.95],
        shoveChance: 0.65, codeSuccess: 0.88, codeTime: [2, 4], rocketStart: [0.45, 0.35, 0.05],
      },
    },
    passRange: 55,
    pressureRadius: 7,
    maxHoldTime: 4.5,
    wardenHoldTime: 0.8,
    supportAhead: 16,
    supportSpread: 13,
    wardenLine: 6,
    wardenFollow: 0.3,          // how far across his targets a warden follows the Comet's sideways position
    lowFlight: 5,               // below this height bots dive only gently…
    lowDive: 0.3,               // …at this share of the dive they want
    hoverRange: 22,             // a warden this close to his guard spot hovers and sidesteps, facing the play
    personalSpace: 3.5,         // bots keep this far from other riders…
    swerveLead: 0.12,           // …plus this many metres per m/s they close in (fewer head-on crashes)
    wardenSpace: 3,             // …plus this much from a rival warden near his targets (touching him is a foul)
    rimSpace: 2.5,              // …and this far from the target frames
    targetGap: 8,               // spots to support or mark from stay this far in front of the targets
    avoidPush: 3,               // how hard they swerve (per metre too close)
    flairChance: 0.003,         // chance per decision to show off a trick when idle
    trackerSpeedCap: 0.97,      // AI trackers never get more than this speed factor, so matches last
    maxAimError: 16,            // degrees of error of a bot's throw at quality 0
    shotSpot: 10,               // bots carry the Comet to this many metres outside the crease…
    shotRange: 34,              // …and shoot from anywhere between the crease and this far beyond it
    coverRange: 40,             // a warden further than this from a target does not cover it at all
    penaltyAim: [0.8, 2.2],     // seconds bots take aim before a penalty shot
    stingerRange: 70,           // swatters throw Stingers at rivals up to this far (the carrier and a hunting tracker at any range)…
    throwRange: 22,             // …and while taming one they close in to about this distance
    shotPick: 4,                // metres of randomness when bots pick the least covered target
  },

  // ── Pitch ──────────────────────────────────────────────────────────────────
  // The playing field is the same in every arena. +X is attacked by the first team, +Z is the side of the penalty boxes.
  pitch: {
    surface: { a: 112, b: 54 },          // grass ellipse half-axes (x, z) at scale 1
    bounds: { a: 126, b: 64, top: 166 }, // flight area at scale 1: an invisible wall around it, balls bounce off it
    hoopX: 92,                          // distance of the targets from the centre line at scale 1
    // Three floating targets per goal, in a triangle. Each is a solid frame (riders and balls bounce off it)
    // around an imaginary target face: radius = the face, where a shot through counts.
    hoops: [
      { z: -12, height: 12, radius: 4 },
      { z: 12, height: 12, radius: 4 },
      { z: 0, height: 24, radius: 4 },
    ],
    hoopRim: 0.5,               // thickness (tube radius) of the solid frame
    rimBounce: 0.55,            // share of speed a ball keeps when it bounces off a frame
    // Rings of the target face, from the centre out: a shot through the inner `within` share of the radius scores `points`.
    // Only the rider holding the Comet sees the face (on the rival targets).
    zones: [
      { within: 0.3, points: 10, label: 'BULLSEYE!', color: '#e5534b' },
      { within: 0.65, points: 7, color: '#fffaf0' },
      { within: 1, points: 4, color: '#6fb7e8' },
    ],
    waterDepth: 0.3,            // the crease is shallow water: its surface is this high over the grass
    // Lines on the grass (m): the edge line this far inside the grass, the centre circle, their widths.
    markings: { edge: 1.5, width: 0.9, centre: 9, centreWidth: 0.7, crease: 1.1 },
    bench: { x: 9, height: 7, out: 5 }, // penalty boxes: metres from the centre line, height, metres beyond the grass
    // Kickoff spots per role: x = metres from the centre line into the own half (fromHoops: metres in front of
    // the own targets), y = height, spread = width the riders of one role spread across.
    formation: {
      striker: { x: 30, y: 16, spread: 20 },
      warden: { fromHoops: 8, y: 16, spread: 10 },
      swatter: { x: 48, y: 22, spread: 26 },
      tracker: { x: 62, y: 34, spread: 10 },
    },
    // Pitch sizes offered in the menu. scale multiplies the grass, the flight area and the arena around it.
    sizes: [
      { id: 'small', name: 'Small', scale: 0.85 },
      { id: 'standard', name: 'Standard', scale: 1 },
      { id: 'large', name: 'Large', scale: 1.3 },
      { id: 'huge', name: 'Huge', scale: 1.6 },
    ],
    defaultSize: 'standard',
    // How the (same-sized) targets follow a bigger pitch. 1 = like the pitch, 0 = not at all.
    hoopHeightFollow: 1,        // heights and the ceiling
    hoopDistanceFollow: 0.7,    // distance from the centre line: goals end up relatively closer
    hoopSpacingFollow: 0.5,     // gap between the three targets of one goal
  },

  // ── Scenery shared by every arena ──────────────────────────────────────────
  world: {
    defaultArena: 'meadow',     // picked in the menu (and remembered by the browser)
    seed: 7,
    groundSize: 2400,
    groundSegments: 120,
    clouds: { count: 30, minY: 85, maxY: 140, spread: 650, drift: 1.4 },
    pollen: 160,
  },

  // ── Arenas ─────────────────────────────────────────────────────────────────
  // An arena is everything around the pitch. Sizes are metres at pitch scale 1 (they grow with the pitch).
  // Add one: an entry here, a scenery module in src/world/arenas/ and a line in src/world/arenas/index.js.
  // sky (optional) recolours the sky and the fog, orbit is the camera flying around behind the menu.
  arenas: {
    meadow: {
      name: 'Meadow',
      orbit: { radius: 165, height: 62, look: 14, squash: 0.7 },
      // Ground: flat inside `flat` (half-axes), hills rising between hills.from and hills.full (× flat).
      // The lake: the ground dips `depth` metres between shore[1] and shore[0] (squared × its ellipse), water at `level`.
      terrain: {
        flat: { a: 142, b: 80 },
        hills: { amplitude: 26, scale: 0.011, from: 1.4, full: 2.1 },
        lake: { x: 70, z: 250, rx: 95, rz: 48, depth: 4, shore: [0.55, 1.6], level: -1.1, flow: 0.02 },
      },
      // clear: no trees inside this × terrain.flat, lakeClear: nor this close to the lake; stretch widens the wood along x.
      trees: { count: 320, minRadius: 175, maxRadius: 520, clear: 1.67, lakeClear: 1.9, stretch: 1.25 },
      // follow: how much further out they move on a bigger pitch (1 = like the pitch), sink: metres under the ground.
      mountains: { count: 22, minRadius: 680, maxRadius: 820, minHeight: 110, maxHeight: 230, stretch: 1.2, follow: 0.4, sink: 12, snowLine: 0.62 },
      // Classic stand on the side of the penalty boxes, a few blocks along the pitch. Each block is one
      // crowd section (its cards form one mosaic); the left blocks cheer for the team defending the left end.
      grandstand: {
        blocks: 6,
        gap: 12,                // metres from the flight boundary to the front row
        aisle: 3,               // metres between two blocks
        rows: 9,
        seats: 22,              // fans per row of a block
        seatWidth: 0.95,
        rowDepth: 1.1,
        rowRise: 0.6,
        front: 1.4,             // height of the front wall
        roof: { height: 5, cover: 0.45 }, // metres over the top row; share of the rows it covers from the back
      },
      // Big screens on the other side, facing the stand: space for the ads (see ads).
      screens: { count: 3, spacing: 60, gap: 16, width: 24, height: 12, lift: 6, frame: 0.8 },
    },

    // The Flavian Amphitheatre as new, in the year 80: bright travertine, marble seats, statues in the arches,
    // the velarium awning over the top rows, and Rome around it. Every ring grows out from the flight area.
    colosseum: {
      name: 'Colosseum',
      sky: { top: '#5eaee8', horizon: '#fbe9c9', fog: '#f6e7c8', fogFar: 1400 },
      orbit: { radius: 330, height: 150, look: 18, squash: 0.8 },
      segments: 240,            // smoothness of every ring of the building
      terrain: {
        flat: { a: 300, b: 235 },
        hills: { amplitude: 30, scale: 0.009, from: 1.1, full: 2.2 },
        colors: { floor: '#e6d6b2', low: '#b8c67e', high: '#d9cf97' },
      },
      colors: {
        marble: '#fbf8f1', travertine: '#f0e6cf', travertineShade: '#dccdab', tuff: '#cbbd9f', wood: '#a67c50',
        gallery: '#7a6c57', bronze: '#c99a44', paint: '#b2412f', purple: '#6d3b7a', statue: '#fdfbf6',
        canvas: ['#f6eddc', '#c85a3d'], plaster: '#ead3a6', roof: '#c4633c', cypress: '#3f6f47', pine: '#5d8a4c', trunk: '#8b6a4c',
      },
      podium: { gap: 8, height: 5, balustrade: 1.2, band: 0.8 }, // the wall around the arena floor (with a painted band)
      // The stands, from the podium up: tiers of rows separated by a walkway and a low wall (balteus) with openings.
      cavea: {
        depth: 64,
        height: 46,
        walkway: 2.2,
        wall: 1.6,
        vomitoria: 40,          // openings in every wall between two tiers
        tiers: [
          { rows: 5, color: 'marble' },       // the podium seats of the senators
          { rows: 10, color: 'travertine' },
          { rows: 10, color: 'travertineShade' },
          { rows: 8, color: 'tuff' },
          { rows: 5, color: 'wood' },         // wooden benches under the colonnade
        ],
        colonnade: 10,          // height of the portico over the top rows
      },
      facade: {
        gap: 6,                 // metres between the top of the stands and the outer wall
        bays: 120,              // arches per ring (the real one has 80; ours is bigger, so more keep the proportions)
        thickness: 2.4,
        ambulatory: 5,          // depth of the dark gallery behind the arches
        entablature: 1.8,       // band on top of every arcade storey
        // Arcade storeys, bottom up (Tuscan, Ionic, Corinthian): height, arch width (share of a bay), sill, capital.
        stories: [
          { height: 13, arch: 0.62, sill: 0.3, capital: 0.5 },
          { height: 14.5, arch: 0.62, sill: 1.2, capital: 0.8, statues: true },
          { height: 14, arch: 0.62, sill: 1.2, capital: 1.2, statues: true },
        ],
        attic: 17,              // the solid top storey with small windows and bronze shields
        mast: 9,                // the velarium masts rise this far over the attic
      },
      velarium: { reach: 0.42, drop: 16 }, // share of the stands the awning covers, metres it slopes down
      // Fans in wedges of the lower tiers: every `stride`-th row, `seats` fans per row of a wedge.
      crowd: { wedges: 16, fill: 0.86, tiers: 3, stride: 2, seats: 20 },
      banners: { count: 2, spacing: 70, width: 26, height: 3.6 }, // ads hanging on the podium, opposite the penalty boxes
      pulvinar: { width: 18, depth: 5, height: 4.5 },            // the emperor's box, behind the penalty boxes
      backdrop: {
        houses: { count: 170, minRadius: 330, maxRadius: 700, size: [8, 22], height: [6, 16] },
        cypresses: { count: 130, minRadius: 280, maxRadius: 720 },
        pines: { count: 90, minRadius: 280, maxRadius: 720 },
        aqueduct: { from: [-720, -470], to: [320, -560], arches: 56, height: 26, width: 6 },
        colossus: { x: -250, z: -175, height: 34 },
      },
    },
  },

  // ── Fans (in every arena) ──────────────────────────────────────────────────
  // Every now and then fans raise cards: a whole section together (each card is one tile of a big mosaic
  // slogan, readable from the pitch) or a few fans alone with small signs. {team} becomes the team name.
  // Letters: A-Z, 0-9, space and ! ? . , - ' : ♥ (see src/render/pixelFont.js).
  crowd: {
    fan: { width: 0.62, height: 0.78, head: 0.4 },
    // Metres over the seat where a mosaic card or a single sign is held, and the size of a single sign.
    card: { lift: 1.15, singleLift: 1.75, single: [1.7, 0.85] },
    tile: 6,                    // pixels of the mosaic picture per card (height; the width follows the card)
    signPixels: 32,             // pixels of a single sign (height)
    every: [5, 11],             // seconds between two waves of cards
    hold: [3, 5],               // seconds the cards stay up
    raise: 0.35,                // seconds to lift or lower them
    mosaicChance: 0.55,         // a wave is a section-wide mosaic (otherwise single signs)
    singleShare: 0.12,          // share of one team's fans that raise single signs
    mosaics: ['GO {team}!', '{team}', 'DEFENCE!', 'SCORE!', 'WE ♥ {team}'],
    signs: ['GO!', '{team}', '♥', 'YES!', '42', 'WOW!'],
    goalMosaic: 'GOAL!',        // every section of the scoring team
    penaltyMosaics: { shooter: 'SCORE!', keeper: 'SAVE IT!' },
    cheer: { jump: 0.9, speed: 11 }, // fans of the scoring team jump this high, this fast
  },

  // ── Ads ────────────────────────────────────────────────────────────────────
  // Shown in turn on the screens (and banners) of every arena. logo: pixel art from src/render/pixelFont.js (LOGOS).
  ads: {
    rotate: 8,                  // seconds per ad
    pixels: 48,                 // pixel height of an ad picture (the width follows the screen)
    list: [
      { logo: 'fortyTwo', text: 'PRAGUE', color: '#ffffff', background: '#15131f' },
    ],
  },

  // ── Graphics ───────────────────────────────────────────────────────────────
  graphics: {
    pixelSize: 1,               // 1 = full resolution, higher = chunkier pixels
    fov: 68,
    fovBoost: 16,               // extra FOV at full boost speed
    near: 0.3,
    far: 1500,
    fogNear: 160,
    fogFar: 1050,
    fogGrow: 0.5,               // a bigger pitch pushes the fog out: far × (1 + (scale - 1) × fogGrow)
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
    trackSharpness: 7,          // how fast the view turns towards a Stinger you threw
    // A warden in front of his targets sees more: the camera pulls back and the view widens,
    // blending back to normal between `near` and `far` metres out from his targets.
    warden: { distance: 12, height: 4.6, fov: 14, near: 24, far: 55, blend: 2.5 },
    walkDistance: 6,            // camera distance while on foot
    walkHeight: 2.6,
    edgeMargin: 5,              // metres the camera may trail behind a rider beyond the edge of the flight area
    watch: { distance: 12, height: 4 }, // a penalty shot seen over the shooter's shoulder (for everyone else)
    hoopClear: 1.5,             // metres the camera keeps in front of a target plane while you are in front of it
    groundClear: 0.8,           // metres the camera keeps above the ground
    orbitSpeed: 0.035,          // menu fly-around (radius and height per arena, see arenas.*.orbit)
    orbitSharpness: 2,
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
    shallows: '#9adbe8',        // the shallow water of the creases
    shallowsLight: '#e2f6fb',
    shore: '#f2dfae',           // lake bed
    water: '#8fd4ea',
    waterLight: '#c6ecf7',
    wood: '#b98a5a',
    woodDark: '#8a6440',
    bristle: '#e8c77e',
    stand: '#fffaf0',
    standShade: '#eadfc9',
    hoop: '#f5c95c',
    hoopBlocked: '#e5534b',
    hoopGlow: '#bff3ff',        // the hover glow under a floating target
    screen: '#2b2a3a',          // frames of the big screens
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
      foulFeed: 'Foul by {name} · penalty shot for {team}',
      penalty: 'PENALTY SHOT!',
      penaltyFeed: 'Penalty shot · {name} against {keeper}',
      saved: 'SAVED!',
      missed: 'MISSED!',
      denied: 'TOO CLOSE!',
      turbo: 'MINI-TURBO',
      glintSpawn: 'THE GLINT IS LOOSE!',
      glintCaught: '{name} caught the Glint!',
      timeUp: 'Time is up · the score decides',
      glintEscaped: 'The Glint slipped away!',
      codeTitle: 'Seal the catch · type the code',
      go: 'GO!',
      typeShot: 'Type to shoot',
      target: 'Target',
      typePass: 'Type to pass to {name}',
      typeTame: 'Tame the Stinger · then throw it at {name}',
      caught: 'CAUGHT · {grade}',
      brokeFree: 'IT BROKE FREE!',
      catchFirst: 'Catch a Stinger first · left button as the ring closes',
      aimPrompt: 'Click your target',
      power: 'Power',
      lockPrompt: 'Click the game to steer with the mouse',
      joystickNote: 'Mouse lock is not available here · the cursor steers like a joystick',
      pullUp: 'PULL UP!',
      outside: 'Edge of the pitch · turn back',
      halfLine: 'Wardens stay in their own half',
      look: 'LOOK',
      playerName: 'You',
      overtime: 'Overtime · the Glint is tiring',
      fumble: 'FUMBLE',
      kickoffAttack: 'You attack the {other} targets',
      win: '{team} WIN',
      draw: 'DRAW',
      needComet: 'You need the Comet to pass or shoot',
      playAgain: 'Play again',
      backToLobby: 'Back to the lobby',
      bot: 'Bot',
      lanConnecting: 'Connecting to the LAN server…',
      lanStatus: '{teams} · {arena} · {level} bots · {size} pitch · host: {host} · {players} connected',
      lanHost: 'You are the host: pick the teams, bots and pitch, then start. Empty places are bots.',
      lanOff: 'Start the game with npm run lan',
      lanWait: 'Pick your place. {host} starts the match.',
      lanRunning: 'A match is on: click a place to take over from a bot and join in.',
      rocket: 'ROCKET START!',
      goodStart: 'GOOD START',
      stall: 'STALLED!',
      holdOut: 'Throw-out · {seconds} s',
      autoPass: 'AUTO PASS',
      benched: 'Back in the game!',
    },
    // What the left mouse button does right now, shown under the crosshair.
    actions: {
      throw: 'THROW',
      charge: 'RELEASE TO THROW',
      reach: 'REACH',
      grab: 'GRAB',
      catch: 'CATCH',
      ram: 'RAM {name}',
      pick: 'CLICK TARGET',
      pass: 'PASS {name}',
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
      tooClose: 'Too close to score · get out of the water or pass',
      shove: '{action} · ram {name}',
      protectedWarden: 'Their Warden is near his targets · ramming him is a foul and a penalty shot',
      reach: '{action} · reach for the Comet',
      getOpen: 'Get open for a pass',
      catch: 'Fly into the red Comet to catch it',
      catchStinger: '{action} as the ring closes · catch the Stinger',
      tame: 'Type to tame it, then click a rival',
      findStinger: 'Meet a Stinger head-on and catch it',
      glintWait: 'The Glint is not out yet · watch the sky',
      glintHidden: 'The Glint vanished · it will reappear soon',
      glintChase: 'The Glint is out · find it',
      grab: '{action} · REACH FOR IT!',
      dives: '{dives} · dive to save',
      warden: 'You hover · W forward · S back · A D sidestep',
      drift: 'Turning? Hold A or D into the turn to drift',
      look: 'Hold {look} to look around',
      rocket: 'Hold W as the 1 appears · rocket start',
      holdOut: 'Protected throw-out · {seconds} s, then it passes itself',
      penaltyReady: 'Penalty shot · get ready',
      penaltyShoot: 'Penalty shot · aim and throw · {seconds} s',
      penaltyKeep: 'Penalty shot against you · save it!',
      penaltyWatch: 'Penalty shot · {name} shoots',
    },
    // Rows of the controls table: [action from controls.keys or 'mouse:left' / 'mouse:right' / 'mouse:move', description].
    controlHelp: [
      ['mouse:move', 'Steer (click the game to lock the mouse)'],
      ['mouse:left', 'Pass to the teammate under the crosshair · throw (hold, release) · catch a Stinger · reach · ram · click a target'],
      ['mouse:right', 'Hold to look around without changing course'],
      ['forward', 'Speed up'],
      ['back', 'Brake and hover (Warden: fly backwards)'],
      ['left', 'Sidestep left · hold it in a left turn to drift'],
      ['right', 'Sidestep right · hold it in a right turn to drift'],
      ['up', 'Climb'],
      ['down', 'Dive'],
      ['boost', 'Boost (uses the meter)'],
      ['action', 'Same as the left mouse button'],
      ['typePass', 'Typed pass or shot, then click a target'],
      ['freeLook', 'Hold to look around without changing course'],
      ['rollLeft', 'Barrel roll left · dodges Stingers and rams (Warden: dive)'],
      ['rollRight', 'Barrel roll right · dodges Stingers and rams (Warden: dive)'],
      ['backflip', 'Backflip (Warden: leap up)'],
      ['corkscrew', 'Corkscrew (Warden: drop down)'],
      ['pause', 'Pause'],
    ],
  },
};
