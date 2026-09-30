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
    targetScore: 242,           // the first team to reach this many points wins the match
    maxMinutes: 0,              // optional hard stop, then the score decides (0 = play until a team reaches targetScore)
    countdown: 3,               // seconds before the whistle
    glintPoints: 150,           // for sealing the Glint (the match goes on)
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
    // Holding the Comet: right after a catch it is tucked in tight, and whoever lost it fumbles for a moment.
    possession: {
      secure: 1,                // seconds after a catch in which bumps and rams cannot knock it loose (a stun still does)
      lostHands: 0.8,           // seconds a rider who lost the Comet cannot catch it back
    },
    foul: {
      minImpact: 7,             // a protected Warden is fouled by rams (left button) that change his speed this much (m/s)…
      bumpImpact: 13,           // …and from plain collisions this hard (flying into him)
      benchTime: 5,             // seconds the fouler sits out at the side of the pitch (from the moment he lands there)
      showTime: 1.6,            // seconds of slow motion after the whistle while the fouler is sent off
      slowMo: 0.35,
      benchTravel: 1.4,         // seconds the fouler flies to the bench…
      benchArc: 6,              // …on an arc this many metres high
    },
    // After a foul the fouled team gets a penalty shot: one shooter alone against the rival Warden,
    // everyone else glides back to their kickoff spots and stands still, and the clock stops.
    penalty: {
      distance: 10,             // metres outside the rival crease where the shooter hovers
      height: 24,               // metres up (grows with the pitch like the targets)
      setup: 2.2,               // seconds everyone glides to their spot before the shooter may throw
      time: 7,                  // seconds to take the shot, then the Comet goes to the Warden
      after: 1.8,               // seconds (slowed down by shotSlowMo) after the throw before play goes on, unless it scored or was caught
      shotSlowMo: 0.5,          // time runs this slow while the shot is on its way
    },
    // A tracker who sealed the Glint plays on in another role. A person picks it with the keys pickRole1 / pickRole2
    // (roles[0] / roles[1]) within choiceTime seconds, otherwise `default`; bots take ai.afterGlintRole.
    afterGlint: {
      roles: ['striker', 'swatter'],
      choiceTime: 6,
      default: 'striker',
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
    loop: true,                 // the mouse pitch goes all the way round: loops and flying upside down…
    maxPitch: 78,               // …or, with loop: false, it stops at this many degrees up or down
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
    // How hard a hit feels (m/s × a weight for where it comes from) decides what it does:
    bumpDv: 3,                  // a wobble…
    knockDv: 7,                 // …the Comet knocked out of the hands…
    stunDv: 24,                 // …or a stun
    // From the side a hit throws you off course and knocks the Comet loose; head-on both riders brake hard;
    // from behind it only pushes you on.
    hit: { side: 1, front: 0.4, rear: 0.15 },
    sideSlow: 30,               // a side hit of this many m/s would stop a rider dead (speed lost = dv / sideSlow)…
    maxSideLoss: 0.8,           // …but never more than this share of the speed
    teammate: 0.3,              // bumps between teammates feel this much softer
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
      up: ['ShiftLeft', 'ShiftRight'],
      down: ['KeyC', 'KeyX'],
      boost: ['Space'],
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
      pickRole1: ['Digit1'],    // after sealing the Glint: play on as rules.afterGlint.roles[0]…
      pickRole2: ['Digit2'],    // …or roles[1]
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
    // A fluttering little cube. Once one tracker has sealed it, it hides for a moment and comes back for the other one.
    glint: {
      radius: 0.2,
      cruiseSpeed: 16,
      burstSpeed: 34,           // faster than a tracker at full throttle, slower than boost
      accel: 42,
      fleeRadius: 16,
      burstTime: 5,             // seconds of stamina for dodging bursts…
      staminaRegen: 0.35,
      recoverAt: 0.6,           // …once spent, it is winded until the stamina is back to this share…
      windedSpeed: 12,          // …and flies this fast: slower than a tracker, the moment to catch it
      jukeRadius: 5,            // a tracker this close makes it dart sideways…
      jukeCooldown: 1.6,        // …but not again for this long: that is the moment to reach
      visibleFor: [12, 22],     // it shows itself for a while…
      hiddenFor: [6, 12],       // …then vanishes and reappears somewhere else
      wanderEvery: [1.2, 2.6],
      jitter: 5,
      grabRadius: 2.6,          // grab radius without reaching
      minAltitude: 4,
      maxAltitude: 44,
      tireTime: 75,             // seconds of one hunt until it is fully tired…
      tiredFactor: 0.72,        // …and flies this much slower
      respawnAfter: 8,          // seconds it hides after being sealed before the next tracker can hunt it
      // Looks: edge of the cube (m), how fast it tumbles (turns per second), wing beats per second and a flutter
      // up and down (m) that is only seen, it does not move the ball.
      look: { size: 0.3, spin: 0.6, flap: 7, flutter: 0.18 },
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
    window: 0.55,
    radius: 3,
    cone: 110,
    ideal: 0.2,
    tolerance: 0.35,
    floor: 0.3,
    cooldown: 0.8,              // seconds before the hands can go up again
    missRecover: 0.35,          // the hands came down empty: a clumsy moment without control
    cue: 1.2,                   // seconds before contact a timing ring shows around an incoming Stinger
    cueRange: 45,               // metres: further Stingers get no ring
    powerMin: 30,               // throw speed (and chase speed) when tamed slowly…
    powerMax: 54,               // …and fast
    wriggle: 8,                 // m/s a Stinger darts off when its holder is interrupted
    cameraFollow: 1.4,          // seconds the camera follows a Stinger you threw
    // A thrown Stinger chases its rival for a while. The better the throw (catch timing × typing × click timing,
    // 0..1), the tighter it turns: its turning circle shrinks from radius[0] to radius[1] metres, however fast it
    // flies, so a sharp turn shakes off only a poor throw. A barrel roll breaks the lock, unless the throw was at
    // least `grip` good (null: never): then it comes round again after the roll.
    homing: {
      time: 2.4,                // seconds it hunts before it becomes a normal Stinger again
      cone: 16,                 // degrees around your aim in which a rival becomes the target
      maxLead: 1,               // it aims where the rival will be when it gets there, at most this many seconds ahead
      clicked: { radius: [10, 3], grip: 0.6 },    // you clicked the rival: a guided missile
      picked: { radius: [16, 7], grip: null },    // nobody clicked: the rival was picked for you
      bot: { radius: [150, 90], grip: null },     // thrown by a bot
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
      diveLeft: { label: 'DIVE', axis: 'roll', shape: 'lean', angle: 70, dir: -1, duration: 0.4, cooldown: 0.45, boost: 0, shift: 6.5, reach: 1.8, recover: 0.1 },
      diveRight: { label: 'DIVE', axis: 'roll', shape: 'lean', angle: 70, dir: 1, duration: 0.4, cooldown: 0.45, boost: 0, shift: 6.5, reach: 1.8, recover: 0.1 },
      diveUp: { label: 'LEAP', axis: 'pitch', shape: 'lean', angle: 50, dir: 1, duration: 0.4, cooldown: 0.45, boost: 0, rise: 5.5, reach: 1.8, recover: 0.1 },
      diveDown: { label: 'DROP', axis: 'pitch', shape: 'lean', angle: 50, dir: -1, duration: 0.4, cooldown: 0.45, boost: 0, rise: -5.5, reach: 1.8, recover: 0.1 },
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
    pressers: 1,                // strikers that go after a rival carrier at once (the others mark)…
    flankOffset: 6,             // …coming in this many metres to the side of the carrier…
    ramSide: 0.5,               // …and ramming (shoulder first) only when the hit comes this much from the side (0 behind, 1 square on)
    ramFacing: 0.8,             // other rams only at a rival this much in front of them (1 = straight ahead)
    carrierSpace: 6,            // teammates keep this far from their own carrier
    afterGlintRole: 'striker',  // a bot tracker plays on as this after sealing the Glint
    tiredGrab: 0.6,             // a fully tired Glint makes trackers reach this much more often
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
    coverMargin: 10,            // a warden goes for shots crossing the target line this close outside his targets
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
    // Four floating targets per goal, set out as a diamond. Each target is a square turned by 45° (a diamond too):
    // a solid frame (riders and balls bounce off it) around an imaginary target face where a shot through counts.
    // radius = from the centre of the face to its corners.
    hoops: [
      { z: 0, height: 36, radius: 5 },
      { z: -12, height: 24, radius: 5 },
      { z: 12, height: 24, radius: 5 },
      { z: 0, height: 12, radius: 5 },
    ],
    hoopRim: 0.5,               // half the thickness of the solid frame
    rimBounce: 0.55,            // share of speed a ball keeps when it bounces off a frame
    // Rings of the target face (smaller diamonds), from the centre out: a shot through the inner `within` share
    // of the radius scores `points`. Only the rider holding the Comet sees the face (on the rival targets).
    zones: [
      { within: 0.3, points: 10, label: 'BULLSEYE!', color: '#e5534b' },
      { within: 0.65, points: 7, color: '#fffaf0' },
      { within: 1, points: 4, color: '#6fb7e8' },
    ],
    waterDepth: 0.3,            // the crease is shallow water: its surface is this high over the grass
    // Lines on the grass (m): the edge line this far inside the grass, the centre circle, their widths.
    markings: { edge: 1.5, width: 0.9, centre: 9, centreWidth: 0.7, crease: 1.1 },
    // Penalty boxes: a floating wooden deck per team, solid like the target frames.
    bench: {
      x: 9,                     // metres from the centre line
      height: 7,                // height of a benched rider (grows with the pitch like the targets)
      out: 5,                   // metres beyond the grass
      deck: 1.45,               // metres from the benched rider down to the middle of the deck
      pole: 0.3,                // width of the pole from the deck down to the grass
      // The parts: size [x, y, z] and centre [x, y, z] in metres from the middle of the deck, +z facing the pitch.
      // color: wood | woodDark | team | teamLight. mirror: a second one at -x. Parts of different colours either
      // stand on each other or sink a few cm into each other, never share a face (it would flicker from far away).
      parts: [
        { size: [5, 0.35, 3.4], at: [0, 0, 0], color: 'wood' },                                  // deck (top at 0.175)
        { size: [5.2, 0.15, 0.2], at: [0, 0.45, 1.6], color: 'woodDark' },                        // front rail
        { size: [0.16, 0.425, 0.16], at: [2.4, 0.3875, 1.6], color: 'woodDark', mirror: true },   // rail posts on the deck
        { size: [0.22, 2.425, 0.22], at: [2.4, 1.3875, -1.6], color: 'woodDark', mirror: true },  // corner posts…
        { size: [0.1, 0.6, 0.9], at: [2.4, 2.25, -1.06], color: 'teamLight', mirror: true },      // …with little flags
        { size: [4.8, 0.7, 0.14], at: [0, 0.525, -1.6], color: 'team' },                          // low back board between them
        { size: [4.8, 0.14, 0.16], at: [0, 0.945, -1.6], color: 'teamLight' },                    // and its top strip
      ],
    },
    // Kickoff spots per role: x = metres from the centre line into the own half (fromHoops: metres in front of
    // the own targets), y = height, spread = width the riders of one role spread across.
    formation: {
      striker: { x: 30, y: 16, spread: 20 },
      warden: { fromHoops: 8, y: 24, spread: 10 },
      swatter: { x: 48, y: 22, spread: 26 },
      tracker: { x: 62, y: 34, spread: 10 },
    },
    // Pitch sizes offered in the menu. scale multiplies the grass, the flight area and the arena around it.
    sizes: [
      { id: 'small', name: 'Small', scale: 0.85 },
      { id: 'standard', name: 'Standard', scale: 1 },
      { id: 'large', name: 'Large', scale: 1.3 },
      { id: 'huge', name: 'Huge', scale: 1.6 },
      { id: 'giant', name: 'Giant', scale: 2 },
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

    // Tauron Arena Kraków (2014) with its LED facade, the roof left open over the flight area, standing in the fields
    // east of Renaissance Kraków around 1600. Here a match starts with free flight: you set off over the Rynek and the
    // match menu opens once you fly into the arena (on the LAN once everybody has gathered there). The arena grows
    // with the pitch like every arena; the city does not (city sizes and places are real metres, see roam and city).
    krakow: {
      name: 'Tauron Arena Kraków',
      sky: { top: '#6fb4e6', horizon: '#fdf0d8', fog: '#f1e9d7', fogNear: 400, fogFar: 2700 },
      orbit: { radius: 360, height: 170, look: 20, squash: 0.85 },
      view: { far: 4600 },      // camera far plane: the city is a few kilometres wide
      clouds: { count: 80, spread: 2900 },
      segments: 200,            // smoothness of every ring of the arena
      // The ground of the whole map (not scaled with the pitch: fixed). flat: the valley (centre x, z in world metres),
      // hills rise beyond it; bumps (city metres, see roam.origin): dome | cone | mesa (steep sides from `rim` × radius);
      // water: rivers and moats are cut `bed` metres deep, their surface lies at `level`, the banks slope over `bank` m.
      terrain: {
        fixed: true,
        smooth: true,
        size: 9000,
        segments: 600,
        flat: { a: 3100, b: 2350, x: -900, z: 300 },
        hills: { amplitude: 110, scale: 0.0017, from: 1.02, full: 1.5 },
        bumps: [
          { x: -60, z: 800, rx: 165, rz: 215, height: 24, shape: 'mesa', rim: 0.72 },    // Wawel hill
          { x: 1250, z: 2200, rx: 420, rz: 420, height: 38, shape: 'dome' },            // Lasota hill…
          { x: 1350, z: 2150, rx: 55, rz: 55, height: 16, shape: 'cone' },              // …with the Krakus Mound on top
          { x: 450, z: 2150, rx: 380, rz: 300, height: 30, shape: 'dome' },             // Krzemionki
          { x: -1500, z: 1150, rx: 380, rz: 330, height: 26, shape: 'dome' },           // Skałki Twardowskiego
        ],
        water: { level: -0.4, bed: -4, bank: 14, flow: 0.015 },
        colors: {
          floor: '#b9d27f', low: '#a9c86f', high: '#d7d08e', bed: '#cfc08e',
          fields: ['#b9d27f', '#a7c46a', '#d8cf86', '#c6db8f', '#9fbe63', '#dcc27a'],
          town: '#cdbb95', plaza: '#d6d4cc',
        },
        fieldSize: [90, 140],   // metres of one field (x, z) in the patchwork around the city
      },
      colors: {
        plaster: ['#efe2c4', '#e9d3a8', '#f3e9d6', '#e4c9a0', '#dcc6b0', '#f1dbbd', '#e8d8c8'],
        roof: ['#b5533a', '#a8472f', '#c0643f', '#9b3f2c', '#b85f45'],
        brick: '#a9513a', brickDark: '#86402f', stone: '#dcd2bf', stoneDark: '#b3a892', attic: '#f3ebdb',
        copper: '#6fae94', lead: '#6d7782', gold: '#eabb3c', wood: '#8b6443', timber: '#5e4630', dark: '#3a3530',
        wall: '#cbb897', thatch: '#c9a95c', tree: ['#5f8f45', '#6f9c4c', '#4f7d3d', '#7aa654'], trunk: '#7b5b3e', scaffold: '#b0905f',
        glass: '#1f2b38', frame: '#39444f', roofMetal: '#e6eaee', concrete: '#c9cdd1',
        seat: '#2e5c9c', seatUpper: '#3a6db2', ribbon: '#101418',
      },
      // The arena (metres at pitch scale 1, out from the edge of the flight area).
      tauron: {
        gap: 6,                 // flight edge to the front wall of the stands
        podium: 3,              // height of that wall
        concourse: 3,           // walkway between the two tiers
        ribbon: 1.8,            // the LED ribbon board along the front of the upper tier
        tiers: [
          { depth: 26, height: 11, rows: 14, color: 'seat' },
          { depth: 22, height: 17, rows: 12, color: 'seatUpper' },
        ],
        facade: { gap: 5, height: 36, bulge: 6, bands: 7 }, // walls: stands to facade; bulge: how far the middle swells out
        roof: { height: 38, thickness: 1.4, reach: 10 },    // the roof ring reaches in to `reach` m past the front wall
        // The LED facade: a strip of `pixels` (width × height) scrolling around the building, in the team colours.
        led: { pixels: [96, 8], repeat: 10, speed: 0.04 },
        crowd: { wedges: 18, fill: 0.84, tiers: 2, stride: 2, seats: 22 },
        ads: { outside: 2, ribbon: 4, width: 30, height: 8, ribbonWidth: 24 },
        plaza: 1.35,            // the paved square around the arena, × the facade ellipse
      },
      // Free flight before the match. World metres: the arena is at (0, 0); `origin` is where the middle of the
      // Rynek lies, and the city (city, landmarks) is laid out in metres from there (+x east, +z south).
      roam: {
        city: 'Kraków',
        arenaLabel: 'Tauron Arena',
        origin: [-1850, -450],
        bounds: { x: -900, z: 300, a: 3400, b: 2600 }, // the edge of the map (ellipse, world metres)
        ceiling: 420,
        speed: 1.6,             // your broom flies this much faster over the city (1 in the match)
        spawn: { at: [-60, -60], height: 30, yaw: 90, spread: 7 }, // city metres, degrees (90 = facing east)
        grid: 60,               // metres per cell of the collision grid
        labelRadius: 170,       // the name of a landmark shows while you are this close
        clearRadius: 1,         // metres the camera keeps from walls and roofs
      },
      // The city (city metres). A district is a walled town or a suburb: streets on a grid (street centre lines at
      // origin + k × pitch), houses along the edges of each block, inside its ellipse (centre, a, b).
      city: {
        seed: 1257,
        districts: [
          { id: 'oldTown', name: 'Old Town', center: [-20, 60], a: 330, b: 470, grid: { origin: [-110.5, -110.5], pitch: [110.5, 110.5], street: 11 }, houses: 'town', walls: 'oldTown' },
          { id: 'wawel', name: 'Wawel Hill', center: [-60, 800], a: 150, b: 200, walls: 'wawel' },
          { id: 'kazimierz', name: 'Kazimierz', center: [650, 1270], a: 300, b: 190, grid: { origin: [560, 1330], pitch: [80, 75], street: 10 }, houses: 'town', walls: 'kazimierz' },
          { id: 'stradom', name: 'Stradom', center: [240, 930], a: 170, b: 85, grid: { origin: [240, 930], pitch: [65, 60], street: 9 }, houses: 'suburb' },
          { id: 'kleparz', name: 'Kleparz', center: [140, -770], a: 210, b: 150, grid: { origin: [140, -770], pitch: [75, 65], street: 10 }, houses: 'suburb' },
          { id: 'garbary', name: 'Garbary', center: [-540, -200], a: 150, b: 230, grid: { origin: [-540, -200], pitch: [70, 70], street: 9 }, houses: 'suburb' },
          { id: 'podgorze', name: 'Podgórze', center: [800, 1800], a: 280, b: 130, grid: { origin: [800, 1800], pitch: [75, 65], street: 9 }, houses: 'suburb' },
        ],
        // Houses: frontage, depth and height ranges (m), roof height as a share of the depth, the share of houses with a
        // Renaissance attic (a parapet hiding the roof), and the share of plots that are built at all.
        houses: {
          town: { front: [7, 12], depth: [14, 22], height: [11, 17], roof: [0.35, 0.5], attic: 0.3, fill: 1 },
          suburb: { front: [8, 14], depth: [8, 12], height: [5, 8], roof: [0.5, 0.7], attic: 0, fill: 0.55 },
        },
        // Town walls: a high inner wall with towers and gates, a low outer wall and a moat (m; moat 0 = none).
        // gates: where the street lines of these grid indices (x lines, z lines) cross the wall.
        walls: {
          oldTown: { height: 11, thickness: 3, towers: 36, tower: [8, 20], outer: { offset: 10, height: 5 }, moat: { offset: 30, width: 26 }, gates: { x: [1, 2], z: [2] } },
          wawel: { height: 8, thickness: 3, towers: 10, tower: [8, 16] },
          kazimierz: { height: 8, thickness: 2.5, towers: 14, tower: [7, 15], gates: { x: [0], z: [0] } },
        },
        gate: { width: 14, size: [12, 24] },      // gap in the wall, gate tower (width, height)
        squares: [                               // open places: [x, z, width, depth], no houses there
          [0, 0, 221, 221],                      // Rynek Główny
          [255, -40, 60, 90],                    // Mały Rynek
          [-150, -150, 70, 60],                  // Plac Szczepański
          [560, 1330, 90, 80],                   // Plac Wolnica (Kazimierz)
          [140, -770, 90, 70],                   // Rynek Kleparski
        ],
        clearance: 6,           // metres kept free around every landmark
        roof: 0.55,             // share of the roof height that counts as solid
        farms: { count: 110, houses: [1, 3], size: [9, 16], height: [5, 7], spread: 18 },
        trees: { count: 1100, size: [0.8, 1.5], clusters: 70, spread: 60 },
        clear: 1.15,            // farms and trees keep this × a district ellipse (and the arena plaza) free
      },
      // The Vistula and its old arm (city metres), under the Wawel and around Kazimierz.
      rivers: [
        { width: 110, points: [[-2600, 440], [-2200, 520], [-1300, 640], [-700, 760], [-330, 870], [-230, 1000], [-120, 1150], [150, 1400], [600, 1560], [1100, 1530], [1600, 1420], [2200, 1300], [2900, 1200], [3800, 1000], [5200, 880]] },
        { width: 40, points: [[-120, 1150], [100, 1080], [400, 1040], [800, 1030], [1100, 1130], [1300, 1330], [1420, 1470]] },
      ],
      bridge: { width: 9, height: 4, pier: 1.2, piers: 7 },
      // Landmarks (city metres, yaw in degrees: 0 = the long axis runs north–south, 90 = east–west with the front
      // to the west). kind picks the model (see src/world/krakow/landmarks.js); the numbers are its main sizes.
      landmarks: {
        clothHall: { name: 'Rynek · Sukiennice', kind: 'hall', at: [0, 0], yaw: 0, size: [22, 100], height: 11, attic: 4 },
        townHall: { name: 'Town Hall Tower', kind: 'townHall', at: [-50, 55], tower: [11, 68], hall: [28, 15, 24] },
        stAdalbert: { name: "St Adalbert's Church", kind: 'church', at: [42, 72], yaw: 90, length: 20, width: 12, height: 10, domes: [[0, 0, 5]] },
        stMary: {
          name: "St Mary's Basilica", kind: 'church', at: [158, -82], yaw: 90, length: 80, width: 26, height: 28, chancel: [30, 16, 25],
          towers: [{ side: 1, size: 10, height: 81, top: 'gothic' }, { side: -1, size: 9, height: 69, top: 'dome' }],
        },
        collegium: { name: 'Collegium Maius', kind: 'court', at: [-205, -35], size: [45, 50], height: 16, court: [22, 26] },
        franciscan: { name: 'Franciscan Church', kind: 'church', at: [-150, 265], yaw: 90, length: 70, width: 22, height: 22, towers: [{ side: -1, size: 8, height: 45, top: 'pyramid', at: 0.55 }] },
        dominican: { name: 'Dominican Church', kind: 'church', at: [80, 250], yaw: 90, length: 80, width: 26, height: 25, turret: true },
        peterPaul: { name: 'Sts Peter and Paul · being built', kind: 'church', at: [-5, 415], yaw: 90, length: 60, width: 26, height: 24, domes: [[0, 8, 9]], scaffold: true },
        stAndrew: { name: "St Andrew's Church", kind: 'church', at: [-30, 475], yaw: 90, length: 32, width: 14, height: 16, towers: [{ side: 1, size: 6, height: 32, top: 'helm' }, { side: -1, size: 6, height: 32, top: 'helm' }] },
        florianGate: { name: 'Florian Gate', kind: 'gate', at: [110.5, -372], size: 12, height: 34 },
        barbican: { name: 'Barbican', kind: 'barbican', at: [110.5, -442], radius: 24, height: 12, turrets: 7, neck: 40 },
        wawelCastle: { name: 'Wawel Royal Castle', kind: 'castle', at: [-10, 855], size: [95, 80], height: 20, court: [60, 46], towers: 26 },
        wawelCathedral: {
          name: 'Wawel Cathedral', kind: 'church', at: [-95, 770], yaw: 90, length: 85, width: 24, height: 26,
          towers: [{ side: 1, size: 10, height: 58, top: 'helm' }, { side: -1, size: 9, height: 52, top: 'helm' }], domes: [[-18, 10, 7, 'gold']],
        },
        dragonDen: { name: "Dragon's Den", kind: 'den', at: [-215, 880], size: 14 },
        stFlorian: { name: "St Florian's Church", kind: 'church', at: [150, -790], yaw: 90, length: 45, width: 18, height: 20, towers: [{ side: 0, size: 8, height: 40, top: 'helm' }] },
        corpusChristi: { name: 'Corpus Christi Church', kind: 'church', at: [710, 1200], yaw: 90, length: 75, width: 26, height: 28, towers: [{ side: 0, size: 10, height: 62, top: 'spire', at: 0 }] },
        stCatherine: { name: "St Catherine's Church", kind: 'church', at: [470, 1290], yaw: 90, length: 75, width: 24, height: 30, turret: true },
        oldSynagogue: { name: 'Old Synagogue', kind: 'hall', at: [930, 1175], yaw: 0, size: [18, 30], height: 10, attic: 3 },
        kazimierzHall: { name: 'Kazimierz Town Hall', kind: 'townHall', at: [560, 1330], tower: [8, 34], hall: [24, 12, 18] },
        krakusMound: { name: 'Krakus Mound', kind: 'marker', at: [1350, 2150] },
        bridge: { name: 'Vistula Bridge', kind: 'bridge', at: [640, 1560], yaw: 0, length: 170 },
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
    // The flat layers of the pitch (grass, lines, crease water, crease lines, blob shadows) are painted over each
    // other in a fixed order, so they never flicker. Only the blob shadows float this high (m) over the grass or
    // the water: enough to stay in front of the ground in the depth test that hides them behind riders.
    shadowLift: 0.1,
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
    // A warden over the water of his crease sees more: the camera pulls back and the view widens (fov: degrees more),
    // the same all the way to his targets (and behind them), blending back to normal over `fade` metres beyond the
    // crease line; `blend` smooths it over time.
    warden: { distance: 12, height: 4.6, fov: 14, fade: 14, blend: 2.5 },
    walkDistance: 6,            // camera distance while on foot
    walkHeight: 2.6,
    edgeMargin: 5,              // metres the camera may trail behind a rider beyond the edge of the flight area
    watch: { distance: 12, height: 4 }, // a penalty shot seen over the shooter's shoulder (for everyone else)
    keepInView: 0.7,            // your rider never drifts further from the middle of the view than this share of half of it
    // A target between the camera and your rider (a warden seen from behind his targets) turns see-through:
    // down to `opacity` while the line of sight passes within `margin` m of it, blending at `speed`.
    seeThrough: { opacity: 0.25, margin: 1.5, speed: 6 },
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
    glint: '#cdb6ff',           // the Glint: a light purple cube
    glintWing: '#ffffff',
    highlight: '#ffd23f',       // HUD: picked targets, the catch ring, good grades, dizzy stars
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
      penaltyGo: 'SHOOT!',
      penaltyFeed: 'Penalty shot · {name} against {keeper}',
      saved: 'SAVED!',
      missed: 'MISSED!',
      denied: 'TOO CLOSE!',
      turbo: 'MINI-TURBO',
      glintSpawn: 'THE GLINT IS LOOSE!',
      glintCaught: '{name} sealed the Glint! +{points}',
      glintFeed: '+{points} for {team} · {name} sealed the Glint',
      timeUp: 'Time is up · the score decides',
      targetReached: '{team} reached {points} points',
      firstTo: 'First to {points} points wins',
      howtoIntro: 'The first team to {target} points wins. Sealing the purple Glint is worth {glintPoints}, and the match goes on.',
      guideTitle: 'How to play · {role}',
      roleChoice: 'Play on as',
      roleOption: '{key} · {role}',
      newRole: 'You play on as {role}',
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
      fumble: 'FUMBLE',
      kickoffAttack: 'You attack the {other} targets',
      win: '{team} WIN',
      draw: 'DRAW',
      needComet: 'You need the Comet to pass or shoot',
      playAgain: 'Play again',
      playMatch: 'Play match',
      playRoam: 'Fly to the arena',   // the Play button in an arena with free flight first
      mapEdge: 'Edge of {city} · turn back',
      compass: '{name} · {distance}',
      metres: '{n} m',
      kilometres: '{n} km',
      arrivalSolo: 'You made it to the arena. Pick your role and start the match, or fly on over {city}.',
      arrivalHost: 'The match starts once everybody is in the arena · {here}/{total} here',
      arrivalWait: '{host} starts the match once everybody is in the arena · {here}/{total} here',
      arrivalHere: 'in the arena',
      arrivalAway: 'on the way',
      startMatch: 'Start match',
      keepFlying: 'Keep flying',
      flyAround: 'Fly around {city}',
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
      ramSide: 'SIDE RAM {name}',  // the hit would come from the side: it knocks the Comet loose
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
      shove: '{action} · ram {name} · from the side it knocks the Comet loose',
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
      roleChoice: 'Glint sealed! Pick how you play on · {seconds} s',
      roam: 'Free flight over {city} · the arrow shows the way to {arena}',
      roamWait: 'In the arena · waiting until everybody is here',
      roamReady: 'Everybody is here · the host starts the match',
      gathering: 'In the arena: {here}/{total}',
    },
    // How to play each role: in the pause menu (your role) and on the menu's How to play page (all roles).
    // Keys: {action} {typePass} {look} {dives} {up} {down} {boost} {pickRole1} {pickRole2};
    // numbers from this file: {window} {ideal} {secure} {hold} {spawn} {glintPoints} {target}; roles: {role1} {role2}.
    guides: {
      striker: [
        'Throw the red Comet through a rival target from outside the shallow water. The nearer the centre of the diamond, the more points.',
        'Click a teammate under the crosshair to pass, hold {action} and release to throw, or press {typePass}, type the word and click the target.',
        'Rivals knock the Comet loose by ramming you from the side, so keep them in front of you or pass. Right after a catch it sits tight for {secure} s.',
        'Without the Comet, ram the carrier from the side ({action} with him under the crosshair). From behind you only push him on.',
      ],
      warden: [
        'Hover in front of your four targets: W forward, S back, A and D sidestep, {up} up and {down} down.',
        '{dives} dive to save and stretch your reach. After a catch you have {hold} s of protected throw-out.',
        'Over the water of your crease nobody may ram you: that is a foul and a penalty shot for your team.',
      ],
      swatter: [
        'The two Stingers hunt everyone. You catch them with your hands, but only from the front: face the Stinger and let it come to you.',
        'When one flies at you a ring appears around it and shrinks. Click {action} as it meets the inner ring, about {ideal} s before it arrives. Your hands stay up for {window} s.',
        'Too early or too late and it stings you. Clicking with nothing coming leaves you clumsy for a moment.',
        'Caught: type the word to tame it (too slow and it breaks free and stings you), then click a rival to throw it at. A clicked rival gets a guided missile.',
        'Stay near your teammates: the Stingers chasing them come your way. The markers show where every Stinger is.',
      ],
      tracker: [
        'After {spawn} s the Glint appears: a small, fluttering purple cube. Find it, fly close and press {action} to reach for it.',
        'It darts away when you come near, but after a dash it is winded and slow for a moment, and the longer the hunt, the slower it gets.',
        'In your hand, type the line of code exactly to seal it: +{glintPoints} for your team. Then play on as {role1} ({pickRole1}) or {role2} ({pickRole2}).',
        'The Glint then comes back for the other tracker. The first team to {target} points wins.',
      ],
    },
    // Rows of the controls table: [action from controls.keys or 'mouse:left' / 'mouse:right' / 'mouse:move', description]
    // ({role1} {role2} as in guides).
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
      ['pickRole1', 'After sealing the Glint: play on as {role1}'],
      ['pickRole2', 'After sealing the Glint: play on as {role2}'],
      ['pause', 'Pause'],
    ],
  },
};
