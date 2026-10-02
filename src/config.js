// ─────────────────────────────────────────────────────────────────────────────
//  SKYHOOP · every tunable value of the game lives in this file.
//  Units: metres, seconds, degrees (converted in code). Colours: CSS hex.
//  After a change: `npm run dev` reloads by itself, or run `npm run build` again.
//  Every text the player reads lives in src/texts/cs.js and src/texts/en.js (the same tree as this file):
//  they are laid over CONFIG in the player's language (src/texts/apply.js).
// ─────────────────────────────────────────────────────────────────────────────

import { API_PREFIX } from '../shared/src/api.js';
import { DEFAULT_LOCALE, LOCALES } from '../shared/src/constants.js';
import { applyTexts } from './texts/apply.js';
import cs from './texts/cs.js';
import en from './texts/en.js';

/** The texts of every language. */
export const TEXTS = { cs, en };

export const CONFIG = {
  // Languages of the game (shared with the server). The player picks one at the start and in the pause menu.
  locale: { default: DEFAULT_LOCALE, available: LOCALES },

  // ── Match flow ─────────────────────────────────────────────────────────────
  match: {
    targetScore: 70,            // the first team to reach this many points wins the match
    maxMinutes: 0,              // optional hard stop, then the score decides (0 = play until a team reaches targetScore)
    countdown: 3,               // seconds before the whistle
    goalCelebration: 2.4,       // seconds of slow motion after a goal (same for everyone)
    goalSlowMo: 0.4,
    endCelebration: 3,          // seconds of slow motion when the match is won
    endSlowMo: 0.35,
    kickoffHeight: 16,
    // Rocket start, like in Mario Kart: hold W (throttle) just as the "1" appears and keep holding.
    // Times are seconds before GO when the throttle went down.
    rocketStart: {
      perfect: [1.05, 0.55],    // pressed in this window: the big turbo
      good: [1.3, 0.2],         // a bit early or late: a small turbo
      stallBefore: 1.3,         // held down earlier than this: the jets splutter
      turboSpeed: [40, 32],     // perfect, good
      turboTime: [1.4, 0.8],
      stallTime: 1.2,
    },
  },

  // ── Rules ──────────────────────────────────────────────────────────────────
  rules: {
    // The crease: shallow water in front of (and behind) each goal. Goals only count when thrown from outside it,
    // carrying the Comet through the goal never counts, and the Warden inside his crease is protected.
    creaseDepth: 16,            // metres from the goal out into the pitch
    deniedBounce: 0.5,          // share of speed a shot from inside the crease keeps when it bounces off the goal
    deniedPush: 0.6,            // metres in front of the goal a denied shot is put back
    // Holding the Comet: right after a catch it is tucked in tight, and whoever lost it fumbles for a moment.
    possession: {
      secure: 1,                // seconds after a catch in which bumps and rams cannot knock it loose (a stun still does)
      lostHands: 0.8,           // seconds a rider who lost the Comet cannot catch it back
    },
    // Carrying the Comet is hard work: the carrier's top speed, boost and turbos (drift, rocket start) are cut to these
    // shares, so rivals can catch up and ram him from the side.
    carry: { speed: 0.86, boost: 0.8, turbo: 0.85 },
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
      height: 24,               // metres up (grows with the pitch like the goals)
      setup: 2.2,               // seconds everyone glides to their spot before the shooter may throw
      time: 7,                  // seconds to take the shot, then the Comet goes to the Warden
      after: 1.8,               // seconds (slowed down by shotSlowMo) after the throw before play goes on, unless it scored or was caught
      shotSlowMo: 0.5,          // time runs this slow while the shot is on its way
    },
  },

  // The league: a match picks two teams (in the menu: your team and the rival team).
  // crest: pixel badge from src/ui/icons.js. wardenKit: wardens wear their own colours, like goalies in football.
  teams: {
    supernova: { crest: 'supernova', color: '#d22f2f', shade: '#9e1c21', light: '#ffd0c4',
      wardenKit: { color: '#5d2d8c', shade: '#421e66', light: '#dccaf1' },
    },
    eclipse: { crest: 'eclipse', color: '#f5b12a', shade: '#c2841b', light: '#fff0c4',
      wardenKit: { color: '#1f3f99', shade: '#152c6d', light: '#c9d6ff' },
    },
    aurora: { crest: 'aurora', color: '#2f8f78', shade: '#1f6655', light: '#c4efe2',
      wardenKit: { color: '#e070a8', shade: '#b24c83', light: '#ffd6ea' },
    },
    bocal: { crest: 'bocal', color: '#3aa7e0', shade: '#2477ab', light: '#cdefff',
      wardenKit: { color: '#ff8a1e', shade: '#cc6614', light: '#ffe0c2' },
    },
  },

  // How many riders of each role a team fields.
  lineup: { striker: 3, warden: 1, gunner: 2 },

  // ── Roles ──────────────────────────────────────────────────────────────────
  // speed/turn multiply the flight values. catchRadius 0 = cannot hold the Comet.
  // mass matters in collisions. Optional per-role overrides:
  //   idleSpeed (speed with no throttle; 0 = hovers in place), forwardSpeed (top speed with the throttle instead of
  //   flight.maxSpeed), strafe / climb (multiply flight.strafeSpeed / climbSpeed), grip (instead of flight.grip),
  //   boostRegen (meter per second), boostAxes (boost speeds up the sidestep and the climb by this much instead of
  //   flying at boost speed), reverseSpeed (flies backwards once stopped), drift (false: never drifts),
  //   ownHalfOnly (soft wall at the centre line), tricks (trick key → entry in tricks.list),
  //   axes (which keys move the rider, see controls.axes), missiles (true: collects beacons and fires missiles).
  roles: {
    striker: { icon: 'comet',
      speed: 1.0, turn: 1.0, catchRadius: 2.8, mass: 1.0,
    },
    // The Warden moves in the plane of his goal: W and S lift and drop him, A and D slide him along it, Shift and C
    // bring him out and back (slower). The mouse turns the view and aims his throw-outs.
    warden: { icon: 'goal',
      speed: 0.95, turn: 1.1, catchRadius: 3, mass: 1.35,
      idleSpeed: 0, forwardSpeed: 14, strafe: 1.6, climb: 1.5, grip: 7, boostAxes: 1.4, drift: false,
      boostRegen: 0.12, reverseSpeed: 11, ownHalfOnly: true,
      axes: { throttle: ['down', 'up'], strafe: ['left', 'right'], lift: ['back', 'forward'] },
      holdTime: 7,              // seconds of protected throw-out after catching the Comet, then it is passed for him
      tricks: { rollLeft: 'diveLeft', rollRight: 'diveRight', backflip: 'diveUp', corkscrew: 'diveDown' },
    },
    gunner: { icon: 'missile',
      speed: 0.97, turn: 1.08, catchRadius: 0, mass: 1.2, missiles: true,
    },
  },

  // ── Flight model ───────────────────────────────────────────────────────────
  flight: {
    cruiseSpeed: 13,            // no throttle
    maxSpeed: 24,               // throttle held
    boostSpeed: 36,             // boost held (uses the boost meter)
    hoverSpeed: 0,              // brake held
    reverseFrom: 0.5,           // m/s: roles that can fly backwards (reverseSpeed) do so once slower than this
    accel: 18,                  // m/s² towards the target speed
    brake: 30,
    grip: 4.5,                  // how quickly velocity follows the scooter (lower = more slide)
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
    boostRegen: 0.022,          // passive refill per second in the arena (roles may override; free flight: see roam)
    minAltitude: 1.2,
    boundsPush: 40,             // acceleration pushing riders back inside the pitch
    stunTime: 1.5,
    knockback: 15,
    stunSink: 3,                // m/s² a stunned rider sinks (touching the ground = falling off)
    stunBrake: 0.3,             // a stunned rider loses speed at this share of `brake`…
    stunDrag: 1.5,              // …and drifts to a stop (share of the velocity lost per second)
    coastDrag: 0.6,             // share of the velocity lost per second while coasting without control
    recoverTurn: 0.35,          // share of mouse turning left while coasting after a miss or a bump
  },

  // Mario Kart style slide: while turning, hold the slide key (A/D) of the same side.
  // The scooter then keeps carving into the turn by itself until you let go of the key.
  drift: {
    minSpeed: 14,               // m/s needed to start a drift…
    holdSpeed: 9,               // …and to keep it going
    minTurnRate: 25,            // deg/s of turning (mouse or arrows) needed to start
    carve: 60,                  // deg/s the scooter keeps turning into the drift on its own
    grip: 1.2,                  // grip while drifting (normal flight uses flight.grip)
    sideYaw: 28,                // degrees the scooter swings sideways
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
  // (and no ball is within reach). A Warden near his goal is never a ram target: that is a foul.
  shove: {
    range: 10,
    cone: 22,                   // degrees around the crosshair
    speed: 34,
    time: 0.3,
    cooldown: 1.2,
    missRecover: 0.25,          // clumsy moment when the ram hits nothing
    lead: 0.15,                 // seconds ahead of the rival a player's ram aims
  },

  // Reach: stretch out to grab the Comet (strikers, wardens).
  reach: {
    time: 0.45,
    cooldown: 0.7,
    recover: 0.55,              // after a miss the rider coasts without control
    cometMultiplier: 1.7,       // catch radius multiplier while reaching
    tryRange: 2.2,              // the left button only reaches when the ball is within this × the reach radius
  },

  // Falling off: a hard landing (or touching the ground while stunned).
  ground: {
    crashSpeed: 16,             // downward speed at touchdown that throws you off the scooter
    cushionHeight: 4,           // below this height the scooter brakes a dive by itself…
    cushion: 30,                // …with this much upward acceleration (m/s²) right above the grass
    dazeTime: 1.4,
    walkSpeed: 5.5,
    waterWalk: 0.55,            // walking speed multiplier in the shallow water of the crease
    splash: 6,                  // splashes per second while wading
    standHeight: 1.05,
    lieHeight: 0.35,            // height of a rider lying on the ground after a fall
    scooterSlide: [3, 9],       // how far the scooter lands from you (m)…
    slideShare: 0.35,           // …this share of your speed over the ground, within those limits
    pickupRadius: 1.5,
    mountTime: 0.7,
    mountLift: 0.3,             // metres over the standing height you climb back on at
    takeoffSpeed: 8,
    warnAltitude: 8,            // HUD warns when diving this close to the ground…
    warnShare: 0.75,            // …at least this share of crashSpeed…
    warnTime: 1.2,              // …and this many seconds from hitting it
    benchInvuln: 1.5,           // seconds of missile immunity after coming back from the bench
  },

  // ── Controls ───────────────────────────────────────────────────────────────
  // Key names are KeyboardEvent.code values. Several keys per action are allowed.
  controls: {
    mouseSensitivity: 0.11,     // degrees per mouse pixel
    invertY: false,
    joystickRate: 150,          // deg/s at full deflection when the mouse is not locked
    joystickDeadzone: 0.06,
    keyTurnRate: 110,           // deg/s for the arrow keys
    // Aimed throws at the rival goal go where the crosshair meets it; up to `margin` (share of the face) beside it
    // still counts, pulled in to `inside` of the way from its middle to its edge. Elsewhere a throw flies down the
    // crosshair, lifted to land `freeAim` metres away.
    goalAim: { margin: 0.25, inside: 0.92 },
    freeAim: 35,
    // Look around without changing course: hold the freeLook key (V). Mouse buttons can be added here
    // (0 left, 1 middle, 2 right); ctrlClickLook makes Ctrl/⌘ + left click count as the first of them.
    freeLookButtons: [],
    ctrlClickLook: false,
    passAssist: 14,             // degrees: a teammate this close to the crosshair gets an assisted pass
    joystickLook: { yaw: 160, pitch: 65 }, // degrees of look per full cursor sweep when the mouse is not locked
    // Which keys (actions below) move a rider: [backwards, forwards] of each axis. A role may set its own (roles.*.axes).
    axes: { throttle: ['back', 'forward'], strafe: ['left', 'right'], lift: ['down', 'up'] },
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
      pause: ['Escape'],
      // The open world (free flight over a city): the phone, the full map, the emote wheel and entering a place.
      phone: ['KeyP'],
      map: ['KeyM'],
      emote: ['KeyG'],
      interact: ['Enter'],
    },
  },

  // ── Balls ──────────────────────────────────────────────────────────────────
  balls: {
    comet: {
      radius: 0.45,
      gravity: 5,
      drag: 0.25,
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
    // and how fast (rad/s) a claimed one pulses.
    look: { core: 0.9, ring: [2.2, 0.18], column: [0.55, 34], opacity: 0.3, spin: 0.8, bob: 0.4, bobSpeed: 2, pulse: 8 },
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
    // A hit knocks the Comet loose and slows the rider down (no stun): top speed and boost × slow for slowTime seconds,
    // pushed away (m/s, at least `lift` of it upwards) and coasting for `recover` seconds.
    hit: { slow: 0.5, slowTime: 2.2, push: 6, lift: 0.25, recover: 0.25 },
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
  // dodge: missiles miss you and bumps are softer. reach: catch radius multiplier. recover: seconds without control after.
  tricks: {
    comboWindow: 1.6,
    maxCombo: 5,
    list: {
      rollLeft: { axis: 'roll', dir: -1, duration: 0.5, cooldown: 0.1, boost: 0.07, dodge: true, shift: 5.5 },
      rollRight: { axis: 'roll', dir: 1, duration: 0.5, cooldown: 0.1, boost: 0.07, dodge: true, shift: 5.5 },
      backflip: { axis: 'pitch', dir: 1, duration: 0.9, cooldown: 0.4, boost: 0.16, rise: 3 },
      corkscrew: { axis: 'corkscrew', dir: 1, duration: 0.8, cooldown: 0.5, boost: 0.2 },
      // Warden saves: a quick dive that stretches the catch radius, then a short recovery.
      diveLeft: { axis: 'roll', shape: 'lean', angle: 70, dir: -1, duration: 0.4, cooldown: 0.45, boost: 0, shift: 6.5, reach: 1.8, recover: 0.1 },
      diveRight: { axis: 'roll', shape: 'lean', angle: 70, dir: 1, duration: 0.4, cooldown: 0.45, boost: 0, shift: 6.5, reach: 1.8, recover: 0.1 },
      diveUp: { axis: 'pitch', shape: 'lean', angle: 50, dir: 1, duration: 0.4, cooldown: 0.45, boost: 0, rise: 5.5, reach: 1.8, recover: 0.1 },
      diveDown: { axis: 'pitch', shape: 'lean', angle: 50, dir: -1, duration: 0.4, cooldown: 0.45, boost: 0, rise: -5.5, reach: 1.8, recover: 0.1 },
    },
  },

  // ── AI ─────────────────────────────────────────────────────────────────────
  ai: {
    difficulty: 'normal',
    // rocketStart: chances of a perfect start, a good start and a stall at the whistle.
    // Wardens: wardenReach multiplies their catch radius, saveError = metres they misjudge where a shot crosses the goal.
    // Gunners: loadTime / loadSuccess = how long they type a beacon's word and how often they manage, loadQuality = the
    // quality (0..1) of the missiles they load, fireChance = how likely they fire when a rival is in their sights.
    levels: {
      easy: {
        reaction: 0.45, speed: 0.88, passQuality: [0.45, 0.8], shotQuality: [0.3, 0.7],
        dodgeChance: 0.15, wardenReach: 0.8, saveError: 6, shoveChance: 0.25, rocketStart: [0.1, 0.35, 0.15],
        loadTime: [2.8, 4.6], loadSuccess: 0.65, loadQuality: [0.3, 0.6], fireChance: 0.3,
      },
      normal: {
        reaction: 0.28, speed: 0.95, passQuality: [0.6, 0.92], shotQuality: [0.45, 0.85],
        dodgeChance: 0.35, wardenReach: 1, saveError: 4.5, shoveChance: 0.45, rocketStart: [0.25, 0.4, 0.08],
        loadTime: [2.2, 3.6], loadSuccess: 0.78, loadQuality: [0.45, 0.8], fireChance: 0.45,
      },
      hard: {
        reaction: 0.16, speed: 1.02, passQuality: [0.75, 1], shotQuality: [0.6, 0.95],
        dodgeChance: 0.6, wardenReach: 1.05, saveError: 4.2, shoveChance: 0.65, rocketStart: [0.45, 0.35, 0.05],
        loadTime: [1.6, 2.8], loadSuccess: 0.9, loadQuality: [0.6, 0.95], fireChance: 0.6,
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

  // ── Pitch ──────────────────────────────────────────────────────────────────
  // The playing field is the same in every arena. +X is attacked by the first team, +Z is the side of the penalty boxes.
  pitch: {
    surface: { a: 92, b: 77 },           // grass ellipse half-axes (x, z) at scale 1 (1.2 : 1, like the Colosseum)
    bounds: { a: 106, b: 88, top: 166 }, // flight area at scale 1: an invisible wall around it, balls bounce off it
    // One big floating goal per team, shaped like <=>: a long hexagon, pointed at both ends, with flat top and bottom
    // edges. A solid frame (riders and balls bounce off it) runs round an imaginary face where a shot through counts.
    // x: distance of its plane from the centre line, height: of its middle, width: from tip to tip, span: from the
    // bottom edge to the top edge, tip: how far each pointed end reaches out beyond the flat edges, rim: half the
    // thickness of the frame. facePixels: texture pixels per metre of the face only the carrier sees.
    goal: { x: 76, height: 24, width: 44, span: 16, tip: 9, rim: 0.6 },
    // How a goal looks: pixels per metre of the face, its opacity, the team-coloured band round the frame (gap to it,
    // half its thickness), the hover glows under the bottom edge (count, cone height and radius, pad height, opacity,
    // pulse share and speed) and how fast a red flash fades (a shot from the crease bouncing off).
    goalLook: {
      facePixels: 3, faceOpacity: 0.82,
      band: { gap: 0.12, tube: 0.16 },
      glow: { count: 3, height: 3.2, radius: 1.6, pad: 0.45, opacity: 0.45, pulse: 0.2, speed: 3.2 },
      flashFade: 1.5,
      blockedTint: 0.85,        // how red the rival goal gets while you carry the Comet where a shot would not count
    },
    // How the goal follows a bigger pitch. 1 = like the pitch, 0 = not at all.
    goalFollow: {
      height: 1,                // its height and the ceiling
      distance: 0.7,            // its distance from the centre line: goals end up relatively closer
      size: 0.5,                // its width and span
    },
    rimBounce: 0.55,            // share of speed a ball keeps when it bounces off a frame or a bench
    // Rings of the goal face (smaller copies of its shape), from the middle out: a shot through the inner `within`
    // share of it scores `points`. Only the rider holding the Comet sees the face (on the rival goal).
    zones: [
      { within: 0.3, points: 10, color: '#e5534b' },
      { within: 0.65, points: 7, color: '#fffaf0' },
      { within: 1, points: 4, color: '#6fb7e8' },
    ],
    waterDepth: 0.3,            // the crease is shallow water: its surface is this high over the grass
    // Lines on the grass (m): the edge line this far inside the grass, the centre circle, their widths.
    markings: { edge: 1.5, width: 0.9, centre: 9, centreWidth: 0.7, crease: 1.1 },
    // Textures: metres per tile of the mown grass; tiles per metre (x, z) of the crease water.
    texture: { grass: 18.5, water: [3, 6] },
    // Penalty boxes: a floating wooden deck per team, solid like the goal frames.
    bench: {
      x: 9,                     // metres from the centre line
      height: 7,                // height of a benched rider (grows with the pitch like the goals)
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
    // Kickoff spots per role: x = metres from the centre line into the own half (fromGoal: metres in front of
    // the own goal), y = height, spread = width the riders of one role spread across.
    formation: {
      striker: { x: 28, y: 16, spread: 22 },
      warden: { fromGoal: 8, y: 24, spread: 10 },
      gunner: { x: 44, y: 26, spread: 34 },
    },
    // Pitch sizes offered in the menu. scale multiplies the grass, the flight area and the arena around it.
    sizes: [
      { id: 'small', scale: 0.85 },
      { id: 'standard', scale: 1 },
      { id: 'large', scale: 1.3 },
      { id: 'huge', scale: 1.6 },
      { id: 'giant', scale: 2 },
    ],
    defaultSize: 'standard',
  },

  // ── Day and night ──────────────────────────────────────────────────────────
  // The time of day runs from 0 (midnight) over 0.25 (sunrise) and 0.5 (noon) to 0.75 (sunset) and round again.
  // Pick a mode in the menu: 'cycle' starts at `start` and a whole day lasts `cycle` seconds; the others stand still at
  // their time `at`. On the LAN the host's mode counts and the server keeps the clock: everybody sees the same sky.
  daylight: {
    cycle: 1200,
    default: 'cycle',
    modes: {
      cycle: { start: 0.32 },
      morning: { at: 0.31 },
      noon: { at: 0.5 },
      evening: { at: 0.735 },
      night: { at: 0.98 },
    },
    // The sun rises towards `azimuth` (degrees: 0 = +z, 90 = +x) and at noon stands `tilt` degrees short of straight
    // overhead. The moon runs the same path half a day behind it, and the stars turn with them.
    path: { azimuth: 115, tilt: 38 },
    // The sky and the light by the height of the sun (-1 straight down … 0 on the horizon … 1 straight up), blended
    // between these keys. The `day` key takes its sky colours from the palette and the arena's sky. hemi: intensity of
    // the light from the sky; light, lightIntensity: the sun (or by night the moon); stars: their brightness;
    // night: 0 day … 1 night (lit windows, floodlights, lamps).
    keys: [
      { sun: -1, skyTop: '#060b1f', skyHorizon: '#162142', fog: '#121a33', clouds: '#3c4766', hemiSky: '#4a5a8f', hemiGround: '#28324a', hemi: 0.75, light: '#a7bbff', lightIntensity: 0.55, stars: 1, night: 1 },
      { sun: -0.14, skyTop: '#121b3f', skyHorizon: '#3a3d6b', fog: '#2c3157', clouds: '#58587e', hemiSky: '#6a72a8', hemiGround: '#343a52', hemi: 0.8, light: '#b9c3ff', lightIntensity: 0.5, stars: 0.85, night: 1 },
      { sun: 0.0, skyTop: '#4a5f9c', skyHorizon: '#f3926a', fog: '#e59a7d', clouds: '#f6b49b', hemiSky: '#ffc4a3', hemiGround: '#7d6d62', hemi: 1.05, light: '#ff9a62', lightIntensity: 1.1, stars: 0.15, night: 0.55 },
      { sun: 0.16, skyTop: '#76b0e2', skyHorizon: '#ffd9ae', fog: '#f6dcbd', clouds: '#fff0dc', hemiSky: '#ffe3c4', hemiGround: '#b0c98a', hemi: 1.3, light: '#ffd9a0', lightIntensity: 1.6, stars: 0, night: 0 },
      { sun: 0.42, day: true, clouds: '#ffffff', hemi: 1.5, lightIntensity: 1.9, stars: 0, night: 0 },
    ],
    horizonFade: 0.08,          // the sun (or moon) light fades out within this height of the horizon as they swap
    sun: { size: 58, glow: 95, glowOpacity: 0.35, distance: 1100 },
    moon: { size: 34, glow: 60, glowOpacity: 0.16, distance: 1080, color: '#eef2ff' },
    stars: { count: 900, size: 2, distance: 1000, color: '#ffffff', seed: 99 },
    // At night a floodlight high over the pitch lights the match (`height` × the goal height scale, intensity × night);
    // the arenas' lamps glow from `off` to `on`.
    floodlight: { color: '#fff3dc', intensity: 1.6, height: 150, spill: 1.15, penumbra: 0.35 },
    lamps: { off: '#5d5a73', on: '#ffe7a8' },
    windows: { color: '#ffcf7a', share: 0.5 }, // lit windows of the cities at night: colour, share of them lit
  },

  // ── Details of the cities (level of detail) ────────────────────────────────
  // The cities are built plain (the base level); close to the camera, and as far as the computer manages, their houses,
  // walls and towers get windows, doors, shutters, cornices, chimneys, balconies and battlements. The world is cut into
  // `chunk` metre squares; the details of a square are built when the camera comes within the level's `radius` (at most
  // `budget` ms of building per frame) and dropped again beyond `radius × hysteresis`. 'auto' starts at level `start` and
  // steps up while the frame rate stays above `up` (frames per second, averaged over `sample` seconds), down below `down`.
  detail: {
    levels: [
      { id: 'base', radius: 0 },
      { id: 'high', radius: 280 },
      { id: 'ultra', radius: 520 },
    ],
    default: 'auto',
    auto: { start: 1, up: 55, down: 40, sample: 2.5 },
    chunk: 120,
    hysteresis: 1.25,
    budget: 3,
    // A house: storeys `storey` m high above a ground floor of `ground` m, a window every `spacing` m (size: width,
    // height; sill over the storey's floor), `margin` m clear at the corners. Windows sit `inset` m into the wall (dark
    // glass), framed by shutters `shutter` wide (as a share of the window) in the house's colour, made darker. The
    // ground floor has a door, or for an insula shop fronts (`shop`: width, height). A cornice `cornice` m deep runs
    // under the roof; `chimney` of the gable houses get a chimney; `balcony` of the insulae get a balcony on each floor.
    house: {
      storey: 3.4, ground: 1.2, spacing: 2.8, window: [1.0, 1.4], sill: 0.9, margin: 1.2, inset: 0.06,
      shutter: 0.35, shutterShade: 0.7, door: [1.4, 2.4], shop: [2.4, 2.6], cornice: 0.35, chimney: 0.4, balcony: 0.3,
      balconySize: [0.8, 0.12], chimneySize: [0.8, 1.6],
    },
    wall: { merlon: [1.2, 1.2], every: 2.4 },    // battlements on the town walls: size (width, height), spacing (m)
    colors: { glass: '#2f3b4a', door: '#5a3e2b', timber: '#7a5636', cornice: '#f6efe0' },
    tree: { blobs: 3, spread: 0.45, size: 0.7 }, // close round trees get extra crowns this far apart, this big (× their crown)
  },

  // ── Scenery shared by every arena ──────────────────────────────────────────
  world: {
    defaultArena: 'krakow',     // picked in the menu (and remembered by the browser)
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
      orbit: { radius: 165, height: 62, look: 14, squash: 0.85 },
      // Ground: flat inside `flat` (half-axes), hills rising between hills.from and hills.full (× flat).
      // The lake: the ground dips `depth` metres between shore[1] and shore[0] (squared × its ellipse), water at `level`.
      terrain: {
        flat: { a: 125, b: 108 },
        hills: { amplitude: 26, scale: 0.011, from: 1.4, full: 2.1 },
        lake: { x: 70, z: 250, rx: 95, rz: 48, depth: 4, shore: [0.55, 1.6], level: -1.1, flow: 0.02 },
      },
      // clear: no trees inside this × terrain.flat, lakeClear: nor this close to the lake; stretch widens the wood along x.
      trees: { count: 320, minRadius: 175, maxRadius: 520, clear: 1.67, lakeClear: 1.9, stretch: 1.1 },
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
      // Floodlight masts round the pitch (they light up at night): at ± `angle` degrees off the long axis at both ends,
      // `gap` metres out from the flight area, `height` metres tall, a pole this thick and a head (width, height, depth).
      masts: { angle: 38, gap: 10, height: 36, pole: 0.9, head: [7, 3.2, 0.8] },
    },

    // The Flavian Amphitheatre as new, in the year 80 when it opened: bright travertine, marble seats, statues in the
    // arches, the velarium awning over the top rows. Every ring grows out from the flight area. Around it ancient Rome
    // to fly over before the match (like Kraków, see roam): the seven hills, the Tiber, the Forum, the Circus Maximus.
    colosseum: {
      sky: { top: '#5eaee8', horizon: '#fbe9c9', fog: '#f6e7c8', fogNear: 400, fogFar: 2700 },
      orbit: { radius: 330, height: 150, look: 18, squash: 0.8 },
      view: { far: 4600 },      // camera far plane: the city is a few kilometres wide
      clouds: { count: 80, spread: 3200 },
      segments: 240,            // smoothness of every ring of the building
      plaza: 1.2,               // the paved square around the amphitheatre, × its outer wall
      // The ground of the whole map (not scaled with the pitch). Places are given in city metres from the middle of the
      // Colosseum (+x east, +z south): where they stood in Rome, but 1.5 times as far from the arena, which is twice
      // its real size. bumps are the hills (dome | cone | mesa), water cuts the Tiber into the ground.
      terrain: {
        fixed: true,
        smooth: true,
        size: 8000,
        segments: 520,
        flat: { a: 3200, b: 3000, x: -350, z: -250 },
        hills: { amplitude: 60, scale: 0.0018, from: 1.02, full: 1.45 },
        bumps: [
          { x: -584, z: 166, rx: 300, rz: 240, height: 35, shape: 'mesa', rim: 0.7 },     // Palatine
          { x: -1200, z: -440, rx: 170, rz: 150, height: 38, shape: 'mesa', rim: 0.7 },   // Capitoline
          { x: -1638, z: 1198, rx: 420, rz: 360, height: 40, shape: 'mesa', rim: 0.55 },  // Aventine
          { x: 600, z: 640, rx: 450, rz: 270, height: 30, shape: 'dome' },                // Caelian
          { x: 560, z: -720, rx: 420, rz: 300, height: 32, shape: 'dome' },               // Esquiline
          { x: 285, z: -1550, rx: 380, rz: 230, height: 34, shape: 'dome' },              // Viminal
          { x: -650, z: -1720, rx: 470, rz: 280, height: 38, shape: 'dome' },             // Quirinal
          { x: -1400, z: -2700, rx: 500, rz: 300, height: 30, shape: 'dome' },            // Pincian, the hill of gardens
          { x: -3300, z: 300, rx: 450, rz: 1600, height: 75, shape: 'dome' },             // Janiculum, over the Tiber
        ],
        water: { level: -0.4, bed: -5, bank: 16, flow: 0.012 },
        colors: {
          floor: '#c9cf8f', low: '#b9c77e', high: '#d8cf97', bed: '#cdbd8c',
          fields: ['#c8cf8a', '#b8c47a', '#d6cc8c', '#c2c986', '#aebc72', '#d9c584'],
          town: '#d8c7a0', plaza: '#e6dcc4',
        },
        fieldSize: [80, 120],   // metres of one field (x, z) in the patchwork of the Campagna
      },
      colors: {
        marble: '#fbf8f1', travertine: '#f0e6cf', travertineShade: '#dccdab', tuff: '#cbbd9f', wood: '#a67c50',
        gallery: '#7a6c57', bronze: '#c99a44', paint: '#b2412f', purple: '#6d3b7a', statue: '#fdfbf6',
        canvas: ['#f6eddc', '#c85a3d'], trunk: '#8b6a4c',
        plaster: ['#ecd9b4', '#e6c79a', '#f0dfc0', '#d9b98e', '#e8cfa7', '#f3e6cc', '#dfc29b', '#d6a77a'],
        roof: ['#c4633c', '#b4553a', '#cf7148', '#a84a33', '#bd5e3e'],
        brick: '#b8653e', brickDark: '#8f4a2c', dark: '#3e3328', lead: '#7d8590', gold: '#e2b84a', granite: '#b5868a',
        sand: '#e8d6a8', lawn: '#8fb35e', villa: '#ecd9b4', villaShade: '#dcc29b', roofTile: '#c4633c',
        tree: ['#5d8a4c', '#4f7d40', '#6c9650'], cypress: ['#3f6f47', '#36603e'], pine: ['#5d8a4c', '#557f45', '#4b7a3e'],
      },
      podium: { gap: 8, height: 5, balustrade: 1.2, band: 0.8 }, // the wall around the arena floor (with a painted band)
      braziers: { count: 28, bowl: [1.2, 0.9], fire: 0.9 },    // fire bowls on the podium wall (they burn at night): bowl radius, height; fire size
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
      // Free flight before the match: you set off over the Forum Romanum, the Colosseum lies to the east.
      roam: {
        shell: 'colosseum',     // the shape of the arena (src/world/arenas/shells.js)
        infiniteBoost: true,    // the boost never runs out outside the arena
        origin: [0, 0],         // the city is laid out round the Colosseum
        bounds: { x: -350, z: -250, a: 3300, b: 3100 },
        ceiling: 420,
        speed: 1.6,
        spawn: { at: [-855, -380], height: 45, yaw: 90, spread: 7 },
        grid: 60,
        labelRadius: 160,
        clearRadius: 1,
        plazaFade: 120,         // metres over which the hills round the arena's square ease down to it
      },
      // Districts (city metres): a street grid turned by grid.yaw degrees, insulae (blocks of flats round a courtyard)
      // or domus (lower houses of the rich), as in houses. paved: the ground is the town's even without houses.
      city: {
        seed: 80,
        districts: [
          { id: 'forum', center: [-855, -380], a: 200, b: 120, paved: true },
          { id: 'palatium', center: [-640, 120], a: 260, b: 200, grid: { origin: [-640, 120], pitch: [70, 64], street: 9, yaw: 25 }, houses: 'domus', paved: true },
          { id: 'carinae', center: [-300, -640], a: 240, b: 170, grid: { origin: [-300, -640], pitch: [56, 50], street: 7, yaw: 12 }, houses: 'insula' },
          { id: 'caputAfricae', center: [380, 170], a: 210, b: 200, grid: { origin: [380, 170], pitch: [56, 52], street: 7, yaw: 25 }, houses: 'insula' },
          { id: 'flaminius', center: [-1750, -800], a: 260, b: 200, grid: { origin: [-1750, -800], pitch: [62, 56], street: 8, yaw: 30 }, houses: 'insula' },
          { id: 'subura', center: [-200, -1050], a: 420, b: 330, grid: { origin: [-200, -1050], pitch: [58, 52], street: 7, yaw: 18 }, houses: 'insula' },
          { id: 'esquiliae', center: [700, -900], a: 450, b: 380, grid: { origin: [700, -900], pitch: [72, 66], street: 8, yaw: -12 }, houses: 'domus' },
          { id: 'caelius', center: [700, 800], a: 420, b: 300, grid: { origin: [700, 800], pitch: [74, 70], street: 8, yaw: 25 }, houses: 'domus' },
          { id: 'velabrum', center: [-1350, 150], a: 260, b: 230, grid: { origin: [-1350, 150], pitch: [55, 50], street: 7, yaw: -20 }, houses: 'insula' },
          { id: 'campus', center: [-2050, -1450], a: 480, b: 600, grid: { origin: [-2050, -1450], pitch: [80, 74], street: 9, yaw: 35 }, houses: 'insula' },
          { id: 'aventinus', center: [-1600, 1250], a: 400, b: 330, grid: { origin: [-1600, 1250], pitch: [70, 64], street: 8, yaw: 10 }, houses: 'domus' },
          { id: 'transTiberim', center: [-2780, 150], a: 320, b: 650, grid: { origin: [-2780, 150], pitch: [60, 55], street: 7, yaw: -8 }, houses: 'insula' },
          { id: 'quirinalis', center: [-700, -1750], a: 380, b: 280, grid: { origin: [-700, -1750], pitch: [72, 65], street: 8, yaw: 30 }, houses: 'domus' },
          { id: 'viminalis', center: [350, -1650], a: 330, b: 250, grid: { origin: [350, -1650], pitch: [64, 58], street: 7, yaw: 5 }, houses: 'insula' },
        ],
        // Houses: frontage, depth and height ranges (m), roof height as a share of the depth, a low hip roof, and the
        // share of plots that are built at all.
        houses: {
          insula: { front: [10, 16], depth: [12, 18], height: [12, 20], roof: [0.18, 0.26], attic: 0, fill: 0.95, roofKind: 'hip' },
          domus: { front: [14, 22], depth: [14, 22], height: [6, 9], roof: [0.22, 0.32], attic: 0, fill: 0.7, roofKind: 'hip' },
        },
        walls: {},
        squares: [                               // open places: [x, z, width, depth], no houses there
          [-855, -380, 330, 170],                // Forum Romanum
          [-831, -633, 120, 90],                 // Forum of Caesar
          [-583, -666, 120, 110],                // Forum of Augustus
          [-583, -382, 150, 120],                // Temple of Peace
        ],
        clearance: 6,           // metres kept free around every landmark
        roof: 0.55,             // share of the roof height that counts as solid
        farms: { count: 90, houses: [1, 3], size: [10, 18], height: [5, 8], spread: 22, walls: ['villa', 'villaShade'], roof: 'roofTile' },
        // Trees: umbrella pines, cypresses and round trees, as shares.
        trees: {
          count: 1400, size: [0.8, 1.4], clusters: 80, spread: 60,
          kinds: [{ shape: 'umbrella', share: 0.45, colors: 'pine' }, { shape: 'cypress', share: 0.35, colors: 'cypress' }, { shape: 'round', share: 0.2, colors: 'tree' }],
        },
        clear: 1.15,            // villas and trees keep this × a district ellipse (and the arena's square) free
      },
      // The Tiber (city metres), round the Tiber Island.
      rivers: [
        { width: 110, points: [[-2505, -3297], [-2754, -2132], [-2505, -1466], [-2196, -966], [-1886, -382], [-1786, -50], [-1824, 366], [-2010, 1032], [-2505, 1864], [-3000, 2697], [-3400, 3400]] },
      ],
      // Aqueducts (city metres): arches `height` metres over the ground every `span` metres, `width` thick.
      aqueducts: [
        { label: [1300, 350], points: [[2700, -150], [1700, 220], [1000, 500], [420, 560], [120, 640], [-250, 520]], height: 24, width: 4, span: 9, color: 'travertineShade', channel: 'travertine' },
      ],
      // Landmarks (city metres, yaw in degrees: 0 = the long axis runs north–south with the front to the north). kind
      // picks the model (src/world/city/landmarks/roman.js); the numbers are its main sizes.
      landmarks: {
        colossus: { kind: 'colossus', at: [-225, -30], height: 34 },
        metaSudans: { kind: 'fountain', at: [-180, 40], height: 17, radius: 8 },
        archTitus: { kind: 'arch', at: [-460, -82], yaw: 90, size: [13.5, 4.8], height: 15.4 },
        templePeace: { kind: 'portico', at: [-583, -382], size: [130, 100], height: 9, temple: { size: [30, 36], height: 14, podium: 3, columns: 6 } },
        basilicaAemilia: { kind: 'basilica', at: [-720, -440], yaw: 90, size: [30, 100], height: 22 },
        basilicaJulia: { kind: 'basilica', at: [-918, -268], yaw: 90, size: [49, 101], height: 22 },
        templeSaturn: { kind: 'temple', at: [-968, -400], yaw: -90, size: [22, 40], height: 11, podium: 9, columns: 6 },
        templeCastor: { kind: 'temple', at: [-780, -268], size: [30, 40], height: 12.5, podium: 7, columns: 8, peripteral: true },
        templeVesta: { kind: 'temple', round: true, at: [-695, -232], size: [15, 15], height: 9, podium: 3 },
        templeCaesar: { kind: 'temple', at: [-732, -310], yaw: 90, size: [26, 30], height: 11, podium: 5.5, columns: 6 },
        tabularium: { kind: 'basilica', at: [-1066, -466], yaw: 70, size: [40, 74], height: 20 },
        templeJupiter: { kind: 'temple', at: [-1290, -382], yaw: 180, size: [53, 63], height: 18, podium: 6, columns: 6, peripteral: true },
        domusTiberiana: { kind: 'palace', at: [-760, -40], yaw: 25, size: [140, 110], height: 24 },
        domusAugusti: { kind: 'palace', at: [-856, 232], yaw: 25, size: [90, 80], height: 14 },
        templeApollo: { kind: 'temple', at: [-690, 330], yaw: -60, size: [24, 44], height: 13, podium: 5, columns: 6 },
        circusMaximus: { kind: 'circus', at: [-862, 690], yaw: 60, size: [118, 600], height: 24, obelisk: 24 },
        templeClaudius: { kind: 'portico', at: [174, 470], size: [140, 160], height: 8, temple: { size: [24, 36], height: 13, podium: 4, columns: 6 } },
        bathsTitus: { kind: 'baths', at: [410, -382], size: [110, 90], height: 22 },
        theatreMarcellus: { kind: 'theatre', at: [-1526, -284], yaw: 135, radius: 65, height: 32 },
        theatrePompey: { kind: 'theatre', at: [-2382, -849], yaw: 100, radius: 75, height: 30 },
        pantheon: { kind: 'temple', at: [-1898, -1398], yaw: 180, size: [44, 46], height: 14, podium: 2, columns: 8 },
        mausoleum: { kind: 'mausoleum', at: [-1973, -2631], radius: 45, height: 40 },
        horologium: { kind: 'obelisk', at: [-1900, -2250], height: 30 },
        pyramid: { kind: 'pyramid', at: [-1414, 2282], size: 30, height: 37 },
        tiberIsland: { kind: 'island', at: [-1786, -50], size: [60, 260], onWater: true, temple: { size: [14, 22], height: 8, podium: 2, columns: 4 } },
        ponsFabricius: { kind: 'stoneBridge', at: [-1730, -80], yaw: 90, width: 8, length: 46, height: 8, bed: 5, onWater: true },
        ponsCestius: { kind: 'stoneBridge', at: [-1842, -20], yaw: 90, width: 8, length: 46, height: 8, bed: 5, onWater: true },
        ponsAemilius: { kind: 'stoneBridge', at: [-1838, 240], yaw: 90, width: 10, length: 150, height: 10, bed: 5, onWater: true },
        capitoline: { kind: 'marker', at: [-1200, -440] },
        aventine: { kind: 'marker', at: [-1638, 1198] },
        janiculum: { kind: 'marker', at: [-3300, 300] },
      },
    },

    // Tauron Arena Kraków (2014) with its LED facade, the roof left open over the flight area, standing in the fields
    // east of Renaissance Kraków around 1600. Here a match starts with free flight: you set off over the Rynek and the
    // match menu opens once you fly into the arena (on the LAN once everybody has gathered there). The arena grows
    // with the pitch like every arena; the city does not (city sizes and places are real metres, see roam and city).
    krakow: {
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
        lamp: [1.6, 0.5, 1.2],  // a floodlight under every truss of the roof (width, height, depth; glows at night)
      },
      // Free flight before the match. World metres: the arena is at (0, 0); `origin` is where the middle of the
      // Rynek lies, and the city (city, landmarks) is laid out in metres from there (+x east, +z south).
      roam: {
        shell: 'tauron',        // the shape of the arena (src/world/arenas/shells.js)
        infiniteBoost: true,    // the boost never runs out outside the arena
        origin: [-1850, -450],
        bounds: { x: -900, z: 300, a: 3400, b: 2600 }, // the edge of the map (ellipse, world metres)
        ceiling: 420,
        speed: 1.6,             // your scooter flies this much faster over the city (1 in the match)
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
          { id: 'oldTown', center: [-20, 60], a: 330, b: 470, grid: { origin: [-110.5, -110.5], pitch: [110.5, 110.5], street: 11 }, houses: 'town', walls: 'oldTown' },
          { id: 'wawel', center: [-60, 800], a: 150, b: 200, walls: 'wawel' },
          { id: 'kazimierz', center: [650, 1270], a: 300, b: 190, grid: { origin: [560, 1330], pitch: [80, 75], street: 10 }, houses: 'town', walls: 'kazimierz' },
          { id: 'stradom', center: [240, 930], a: 170, b: 85, grid: { origin: [240, 930], pitch: [65, 60], street: 9 }, houses: 'suburb' },
          { id: 'kleparz', center: [140, -770], a: 210, b: 150, grid: { origin: [140, -770], pitch: [75, 65], street: 10 }, houses: 'suburb' },
          { id: 'garbary', center: [-540, -200], a: 150, b: 230, grid: { origin: [-540, -200], pitch: [70, 70], street: 9 }, houses: 'suburb' },
          { id: 'podgorze', center: [800, 1800], a: 280, b: 130, grid: { origin: [800, 1800], pitch: [75, 65], street: 9 }, houses: 'suburb' },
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
        farms: { count: 110, houses: [1, 3], size: [9, 16], height: [5, 7], spread: 18, walls: ['wood', 'timber'], roof: 'thatch' },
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
        clothHall: { kind: 'hall', at: [0, 0], yaw: 0, size: [22, 100], height: 11, attic: 4 },
        townHall: { kind: 'townHall', at: [-50, 55], tower: [11, 68], hall: [28, 15, 24] },
        stAdalbert: { kind: 'church', at: [42, 72], yaw: 90, length: 20, width: 12, height: 10, domes: [[0, 0, 5]] },
        stMary: {
          kind: 'church', at: [158, -82], yaw: 90, length: 80, width: 26, height: 28, chancel: [30, 16, 25],
          towers: [{ side: 1, size: 10, height: 81, top: 'gothic' }, { side: -1, size: 9, height: 69, top: 'dome' }],
        },
        collegium: { kind: 'court', at: [-205, -35], size: [45, 50], height: 16, court: [22, 26] },
        franciscan: { kind: 'church', at: [-150, 265], yaw: 90, length: 70, width: 22, height: 22, towers: [{ side: -1, size: 8, height: 45, top: 'pyramid', at: 0.55 }] },
        dominican: { kind: 'church', at: [80, 250], yaw: 90, length: 80, width: 26, height: 25, turret: true },
        peterPaul: { kind: 'church', at: [-5, 415], yaw: 90, length: 60, width: 26, height: 24, domes: [[0, 8, 9]], scaffold: true },
        stAndrew: { kind: 'church', at: [-30, 475], yaw: 90, length: 32, width: 14, height: 16, towers: [{ side: 1, size: 6, height: 32, top: 'helm' }, { side: -1, size: 6, height: 32, top: 'helm' }] },
        florianGate: { kind: 'gate', at: [110.5, -372], size: 12, height: 34 },
        barbican: { kind: 'barbican', at: [110.5, -442], radius: 24, height: 12, turrets: 7, neck: 40 },
        wawelCastle: { kind: 'castle', at: [-10, 855], size: [95, 80], height: 20, court: [60, 46], towers: 26 },
        wawelCathedral: {
          kind: 'church', at: [-95, 770], yaw: 90, length: 85, width: 24, height: 26,
          towers: [{ side: 1, size: 10, height: 58, top: 'helm' }, { side: -1, size: 9, height: 52, top: 'helm' }], domes: [[-18, 10, 7, 'gold']],
        },
        dragonDen: { kind: 'den', at: [-215, 880], size: 14 },
        stFlorian: { kind: 'church', at: [150, -790], yaw: 90, length: 45, width: 18, height: 20, towers: [{ side: 0, size: 8, height: 40, top: 'helm' }] },
        corpusChristi: { kind: 'church', at: [710, 1200], yaw: 90, length: 75, width: 26, height: 28, towers: [{ side: 0, size: 10, height: 62, top: 'spire', at: 0 }] },
        stCatherine: { kind: 'church', at: [470, 1290], yaw: 90, length: 75, width: 24, height: 30, turret: true },
        oldSynagogue: { kind: 'hall', at: [930, 1175], yaw: 0, size: [18, 30], height: 10, attic: 3 },
        kazimierzHall: { kind: 'townHall', at: [560, 1330], tower: [8, 34], hall: [24, 12, 18] },
        krakusMound: { kind: 'marker', at: [1350, 2150] },
        bridge: { kind: 'bridge', at: [640, 1560], yaw: 0, length: 170 },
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
    cheer: { jump: 0.9, speed: 11 }, // fans of the scoring team jump this high, this fast
  },

  // ── Ads ────────────────────────────────────────────────────────────────────
  // Shown in turn on the screens (and banners) of every arena. logo: pixel art from src/render/pixelFont.js (LOGOS).
  ads: {
    rotate: 8,                  // seconds per ad
    pixels: 48,                 // pixel height of an ad picture (the width follows the screen)
    list: [
      { logo: 'fortyTwo', color: '#ffffff', background: '#15131f' },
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
    maxFrameStep: 0.05,         // s: a longer frame (a slow computer, a background tab) slows the game instead of skipping
    speedLines: 70,
    maxParticles: 1400,
    shadowOpacity: 0.22,
    riderScale: 1.25,           // visual size of riders (does not change physics)
    playerMarker: 0.045,        // size of the arrow above your own rider (0 hides it)
    bubbleOpacity: 0.32,
    groundScooter: 0.75,        // metres a scooter lying on the ground sits above it (its hull reaches below the seat)
    // The flat layers of the pitch (grass, lines, crease water, crease lines, blob shadows) are painted over each
    // other in a fixed order, so they never flicker. Only the blob shadows float this high (m) over the grass or
    // the water: enough to stay in front of the ground in the depth test that hides them behind riders.
    shadowLift: 0.1,
  },

  // ── Jet scooter ────────────────────────────────────────────────────────────
  // The racing jet scooter every rider sits on, like a jet ski with thrusters (metres before graphics.riderScale;
  // +z forward, y up from the seat). Parts work like the bench parts: a box has a size and a centre `at`; a profile
  // is a side outline [z, y] extruded `width` across (centred on `at`[0] = x); a cylinder has a radius, a length along
  // its `axis` and a centre. Parts of different colours never share a face. Colours: team | teamLight | teamShade
  // (the rider's kit) or a key of `colors`.
  scooter: {
    colors: { seat: '#2b2a3a', metal: '#c4cad4', dark: '#3a3848', nozzle: '#5d5a73', glass: '#33465c' },
    parts: [
      { profile: [[-1.2, -0.72], [-1.2, -0.42], [0.55, -0.42], [1.25, -0.4], [1.75, -0.5], [1.35, -0.7], [-0.95, -0.78]], width: 0.86, at: [0], color: 'team' }, // hull
      { size: [0.88, 0.04, 1.7], at: [0, -0.42, -0.3], color: 'teamLight' },              // deck stripe
      { size: [0.38, 0.38, 1.25], at: [0, -0.23, -0.35], color: 'seat' },                 // seat
      { profile: [[0.28, -0.42], [0.28, -0.08], [0.75, -0.12], [1.5, -0.42]], width: 0.62, at: [0], color: 'teamShade' }, // cowl
      { size: [0.5, 0.16, 0.05], at: [0, 0.0, 0.82], color: 'glass' },                    // windscreen
      { size: [0.1, 0.34, 0.1], at: [0, 0.07, 0.68], color: 'dark' },                     // steering column
      { size: [0.76, 0.06, 0.07], at: [0, 0.24, 0.72], color: 'metal' },                  // handlebar…
      { size: [0.13, 0.08, 0.09], at: [0.33, 0.24, 0.72], color: 'dark', mirror: true },  // …and its grips
      { size: [0.12, 0.1, 1.5], at: [0.58, -0.56, -0.05], color: 'dark', mirror: true },  // missile rails
      { cylinder: 0.15, length: 0.45, axis: 'z', at: [0.24, -0.56, -1.3], color: 'metal', mirror: true },   // rear thrusters…
      { cylinder: 0.17, length: 0.06, axis: 'z', at: [0.24, -0.56, -1.55], color: 'nozzle', mirror: true }, // …their nozzles
      { cylinder: 0.17, length: 0.08, axis: 'y', at: [0, -0.82, 0.75], color: 'dark' },  // lift jets under the hull
      { cylinder: 0.17, length: 0.08, axis: 'y', at: [0, -0.82, -0.6], color: 'dark' },
      { profile: [[-1.18, -0.42], [-1.18, -0.1], [-0.88, -0.42]], width: 0.06, at: [0], color: 'teamLight' }, // tail fin
    ],
    // The flames of the jets (in the light team colour): the rear ones from `rear` (nozzle exits) backwards, growing
    // from length[0] (idle) to length[1] (full throttle) and length[2] (boost); the lift jets downwards from `lift`.
    jets: {
      rear: [[0.24, -0.56, -1.58], [-0.24, -0.56, -1.58]],
      lift: [[0, -0.86, 0.75], [0, -0.86, -0.6]],
      radius: 0.13,
      length: [0.25, 0.9, 1.9],
      liftLength: [0.3, 0.8],
      flicker: 0.12,            // share the flames flicker by…
      flickerSpeed: 37,         // …this fast (rad/s); spluttering after a botched rocket start, they pulse at stallSpeed
      stallSpeed: 23,
      opacity: 0.85,
    },
    rails: [[0.58, -0.43, 0], [-0.58, -0.43, 0]], // where the loaded missiles sit (left and right)
    exhaust: 0.6,               // chance per frame of an exhaust puff behind a boosting rival
    // Skins from crafting and the shops (ids: SKIN_IDS in shared/src/constants.js; DEFAULT = the team kit). They paint
    // the scooter only, in the city and in matches, and change nothing else. `colors` repaints parts of `colors` above.
    skins: {
      SUNSET: { color: '#ff7a3d', shade: '#c4492a', light: '#ffd8a8' },
      MINT: { color: '#3fc8a0', shade: '#24997a', light: '#c8fbe9' },
      NIGHT: { color: '#2c3466', shade: '#1b2147', light: '#9fb4ff', colors: { seat: '#141729', glass: '#7fa6ff' } },
      GOLD: { color: '#e8b830', shade: '#b4861a', light: '#fff1b0', colors: { metal: '#fff6cf' } },
      DRAGON: { color: '#2f8a3b', shade: '#1d5c27', light: '#ffb347', colors: { seat: '#7a1e1e', nozzle: '#c43c2a' } },
    },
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

  // Purely cosmetic reactions to game events (core/feedback.js). Particle bursts: { count, speed (m/s), life (s),
  // gravity }; bump and solidBump grow with the strength of the hit (m/s): count + strength × countPerDv (at most
  // maxCount), speed + strength × speedPerDv. Camera shakes; sounds of others are heard within hearRadius metres.
  feedback: {
    hearRadius: 55,
    goodTyping: 0.7,            // typing quality that sounds good
    shake: { missileFire: 0.25, missileHit: 1, fall: 1.2, perDv: 1 / 12 },
    celebrate: { afterGoal: 1, matchOver: 6 }, // seconds the stands celebrate: beyond match.goalCelebration; the winner
    bursts: {
      catch: { count: 10, speed: 4, life: 0.4, gravity: 0 },
      beaconClaim: { count: 14, speed: 5, life: 0.5, gravity: 0 },
      missileFire: { count: 10, speed: 4, life: 0.35, gravity: 0 },
      missileHit: { count: 26, speed: 9, life: 0.6, gravity: -3 },
      missileBlast: { count: 12, speed: 5, life: 0.5, gravity: 0 },
      fall: { count: 26, speed: 6, life: 0.7, gravity: -8 },
      foulVictim: { count: 16, speed: 5, life: 0.6, gravity: 0 },
      foulBench: { count: 14, speed: 4, life: 0.5, gravity: 0 },
      unbenched: { count: 12, speed: 4, life: 0.5, gravity: 0 },
      goalDenied: { count: 20, speed: 6, life: 0.5, gravity: 0 },
      stall: { count: 18, speed: 3, life: 0.8, gravity: 1 },
      trickStart: { count: 6, speed: 3, life: 0.4, gravity: 0 },
      goal: { count: 120, speed: 16, life: 1.8, gravity: -7 },
      splash: { count: 5, speed: 2.5, life: 0.4, gravity: -9 },   // walking in the water (ground.splash: how often)
      bump: { count: 4, countPerDv: 1.2, maxCount: 24, speed: 3, speedPerDv: 0.4, life: 0.4, gravity: 0 },
      solidBump: { count: 4, countPerDv: 1, maxCount: 24, speed: 3, speedPerDv: 0.3, life: 0.4, gravity: 0 },
    },
    // Trails and sparks every frame: chances per frame, lives in seconds. Drift sparks per stage, dust before the
    // first stage; jets of others boosting (scooter.exhaust: how often), stalling, on the way to the bench; dizzy
    // stars over a fallen rider (a second); the flying Comet above minSpeed m/s.
    trails: {
      sparkChance: 0.6, dust: { chance: 0.35, life: 0.18 }, boost: 0.4, stall: { chance: 0.5, life: 0.5 }, bench: 0.5,
      dazeRate: 10, comet: { minSpeed: 10, life: 0.35 },
    },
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
    trackSharpness: 7,          // how fast the view turns towards a missile you fired
    // A warden over the water of his crease sees more: the camera pulls back and the view widens (fov: degrees more),
    // the same all the way to his goal (and behind it), blending back to normal over `fade` metres beyond the
    // crease line; `blend` smooths it over time.
    warden: { distance: 12, height: 4.6, fov: 14, fade: 14, blend: 2.5 },
    walkDistance: 6,            // camera distance while on foot
    walkHeight: 2.6,
    edgeMargin: 5,              // metres the camera may trail behind a rider beyond the edge of the flight area
    watch: { distance: 12, height: 4 }, // a penalty shot seen over the shooter's shoulder (for everyone else)
    keepInView: 0.7,            // your rider never drifts further from the middle of the view than this share of half of it
    // A goal between the camera and your rider (a warden seen from behind his goal) turns see-through:
    // down to `opacity` while the line of sight passes within `margin` m of its frame, blending at `speed`.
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
    stand: '#fffaf0',
    standShade: '#eadfc9',
    goal: '#f5c95c',            // the frame of a goal
    goalBlocked: '#e5534b',
    goalGlow: '#bff3ff',        // the hover glow under a floating goal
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
    missile: '#e3e7ee',         // body of a missile…
    missileTip: '#e5534b',      // …its nose…
    missileFlame: '#ffb347',    // …its flame
    smoke: '#ece6da',           // the trail behind a missile
    beacon: '#5fe0c0',          // a beacon over the pitch (its light column and ring)…
    beaconCore: '#ffffff',      // …and its bright core
    highlight: '#ffd23f',       // HUD: picked targets, the lock on a rival, good grades, dizzy stars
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
    // Reading panels (phone, dialogues, outcomes, shops), WCAG AA contrast against `surface`. good / neutral / bad
    // colour the verdicts (always together with an icon and a word).
    light: {
      surface: '#fffaf0', surfaceAlt: '#f3e9d6', text: '#1f1d2b', textSoft: '#4a475c', border: '#2b2a3a',
      accent: '#f2b33d', onAccent: '#1f1d2b', link: '#1f5fbf', focus: '#1f5fbf',
      good: '#1e7a46', neutral: '#5d5a73', bad: '#b3261e', warning: '#8a5a00', overlay: 'rgba(31, 29, 43, 0.55)',
    },
    dark: {
      surface: '#1f1d2b', surfaceAlt: '#2b2a3a', text: '#f5f1e8', textSoft: '#c9c4d6', border: '#0e0d14',
      accent: '#f2b33d', onAccent: '#1f1d2b', link: '#8fc1ff', focus: '#8fc1ff',
      good: '#5fd18b', neutral: '#b9b5c8', bad: '#ff8a80', warning: '#ffcf66', overlay: 'rgba(8, 8, 14, 0.7)',
    },
  },

  audio: {
    volume: 0.6,
    engine: 0.22,               // the hum of your jets (rises with speed)
    wind: 0.16,
    alarm: 0.2,                 // the warning while a rival missile closes in on you
  },

  ui: {
    fontDisplay: "'Silkscreen', 'Courier New', monospace",
    fontBody: "'Pixelify Sans', 'Trebuchet MS', sans-serif",
    fontCode: "'VT323', 'Courier New', monospace",
    feedLength: 4,
    feedLife: 5,
    // Seconds a popup and a leaving feed line stay: the same as their animations in styles/game.css.
    popupLife: 1.2,
    popupLongLife: 1.8,
    feedFade: 0.4,
    missileMark: 40,            // metres: a rival missile this close gets an arrow at the edge of the screen
    // The map of the city during free flight (bottom right, north up): `radius` metres round you on a canvas of `size`
    // pixels, drawn from a picture of the whole map at `metresPerPixel`. Hills are shaded darker by `hillShade` per
    // `hillStep` metres; colours of houses, landmarks, walls and the arena.
    cityMap: { size: 132, radius: 650, metresPerPixel: 3, hillShade: 0.12, hillStep: 15, hillShadeMax: 0.6, sample: 6, house: '#b9805c', landmark: '#fffaf0', wall: '#7a6c57', arena: '#f2b33d' },
    // Everything that is read rather than glanced at (phone, dialogues, outcomes, panels, hints) uses a highly legible
    // font; the pixel fonts stay for big titles and HUD numbers. Base sizes in px (WCAG: at least 16, the phone 15),
    // scaled by the player's font size (settings.fontScale, one of `steps`, in the pause menu).
    fontRead: "'Atkinson Hyperlegible Next', 'Atkinson Hyperlegible', 'Lexend', 'Segoe UI', system-ui, sans-serif",
    fontSize: { base: 16, phone: 15, small: 14, title: 22 },
    fontScale: { default: 1, steps: [0.9, 1, 1.15, 1.3] },
    // Colours of the reading panels: 'auto' follows the system (prefers-color-scheme). See palette.light / palette.dark.
    themes: { default: 'auto', list: ['auto', 'light', 'dark'] },
  },

  // ── The open world: other players, emotes, places, restrictions, the map ──
  // Other players of the shared world: shown NET.interpDelay late (like a LAN match) from the last `keep` snapshots.
  // Within `nearRadius` metres a whole rider on a scooter (their skin, the jersey of `team`), further only a marker
  // (screen size, metres above them), beyond `farRadius` nothing.
  worldPlayers: { team: 'bocal', nearRadius: 260, farRadius: 3000, keep: 12, marker: { size: 0.016, lift: 3 } },
  // Emotes over a rider: shown `show` seconds, `size` of the screen, `lift` metres above, bobbing (metres, rad/s), within
  // `radius` metres of the camera.
  // The wheel (G): its radius in px, the centre that picks nothing (share of the radius).
  emotes: { show: 3.2, size: 0.05, lift: 4.6, bob: [0.25, 3], radius: 500, wheel: { radius: 130, deadzone: 0.3 } }, // radius: metres they are seen from
  // Places of the city (GET /map/pois): a beam of light and a floating icon per place within `viewRadius` metres,
  // fading out over the last `fade` share. Fly within `interact.radius` metres slower than `maxSpeed` m/s and Enter
  // goes in. Buildings up for auction glow (`highlight`: opacity, pulse amount and speed, metres around the house).
  poi: {
    viewRadius: 1100,
    fade: 0.25,
    nearFade: [6, 30],          // metres from a beam's axis: invisible within the first, full beyond the second
    beam: { radius: 0.9, height: 70, opacity: 0.3 },
    icon: { size: 6, lift: 20, bob: [1.2, 1.4] },
    interact: { radius: 34, maxSpeed: 9, height: 30 }, // height: metres above or below the place that still count
    highlight: { color: '#ffd23f', opacity: 0.32, pulse: [0.12, 2.2], margin: 1.5, roof: 0.5 }, // roof: × the depth
    kinds: {
      SHOP: { icon: 'shop', color: '#e5534b' },
      CRAFTING: { icon: 'crafting', color: '#b98a5a' },
      QUEST: { icon: 'ring', color: '#e070a8' },
      NPC: { icon: 'npc', color: '#6fb7e8' },
      LOGIC: { icon: 'logic', color: '#c77dff' },
      ARENA: { icon: 'arena', color: '#5aa962' },
      AUCTION: { icon: 'auction', color: '#ffd23f' },
      BANK: { icon: 'bank', color: '#4f9d6b' },
    },
  },
  // The map of the city (M): the whole plan fitted in the screen, zoomable (wheel, + and -), places as icons, the
  // price bands of DISTRICT_TIERS as rings round the arena, players as dots.
  fullMap: {
    zoom: { min: 1, max: 4, step: 1.25 },
    icon: 20,                   // px of a place's icon
    playerDot: 5,               // px
    arrow: { length: 9, width: 6 },
    tierColors: { 3: '#e5534b', 2: '#f2b33d', 1: '#5aa962' },
    tierAlpha: 0.12,
    focusPulse: [14, 3],        // px and rad/s of the ring round a place shown from a quest
    labelGap: 4,                // px between an icon and its name
    landmarkZoom: 2,            // names of the landmarks and places show from this zoom on
    tierDash: [6, 4],           // px: the dashed rings of the price bands…
    line: 2,                    // …their width, and of a highlighted house
    highlightLine: 3,
    iconPad: 2,                 // px of colour round a place's icon
    pan: 0.15,                  // share of the view the arrow keys move it
  },

  // The phone (key P, only in free flight): its apps in the order of the home screen, the zoom of its map app.
  // The deepfake ad plays in `video` (pixels, scaled up): the lips lag `lipLag` s behind the words, the face ghosts by
  // `ghost` pixels, and a frame glitches with `glitch` chance; words of the caption come every `wordTime` s.
  phone: {
    apps: ['chat', 'inbox', 'quests', 'wallet', 'market', 'crypto', 'map'], mapZoom: 3, clock: 24,
    video: { width: 96, height: 54, fps: 12, lipLag: 0.45, ghost: 1, ghostAlpha: 0.35, glitch: 0.06, wordTime: 0.42, blink: 3.1, blinkTime: 0.12 },
  },
  // The crypto chart (a line of one asset): seconds between refreshes, its height (px), padding for the axes (px),
  // the dash of your average buy price, how many points the table view lists, the step of the amount field.
  cryptoChart: { poll: 5, height: 180, pad: [10, 12, 22, 44], dash: [5, 4], line: 2, marker: 4, table: 12, qty: 1, qtyStep: 0.1 },
  // Chats with NPCs: seconds an NPC "types" before each new line shows (none with reduced motion).
  chat: { typing: 0.7 },
  // Notifications (toasts): seconds on screen, how many at once.
  toasts: { life: 7, max: 4 },
  // The money UI: seconds the coins of an outcome count up (none with reduced motion), transactions shown.
  // Loans: the amount asked for at first and the step of its field.
  // Hours a scooter can be rented for in a scooter shop; the price an offer starts with (the player sets it).
  economyUi: { countUp: 1.1, ledger: 40, loanAmount: 2500, loanStep: 100, rentalHours: [1, 2, 4, 8, 24], offerPrice: 100 },

  // Challenges of the city (GET /challenges): rings (TorusGeometry: tube thickness, segments) glowing `next` for the ring
  // to fly through, `idle` for the others; `countdown` seconds before the clock runs; a DISCOVERY counts within
  // `discoveryRadius` metres of its place (the server checks again); the leaderboard shows `board` rows.
  challenges: {
    tube: 0.8, segments: [10, 40], colors: { idle: '#f2b33d', next: '#ffd23f', start: '#e070a8' }, opacity: { idle: 0.35, next: 0.95 },
    pulse: [0.08, 4], countdown: 3, discoveryRadius: 25, board: 10,
  },

  // ── Server and the online world ────────────────────────────────────────────
  // Where the economy and the shared world come from (src/net/source.js): a page the server sent (it adds a meta tag)
  // talks to its own origin; otherwise the mocks (development builds only, src/net/mock/); otherwise `devOrigin` when
  // the page runs on http(s). With none of them answering the game is offline: Solo, free flight and bot matches.
  server: {
    mocks: false,               // the development build talks to devOrigin; true (or ?mocks in the address) uses the mocks
    devOrigin: 'http://localhost:8080',
    apiPath: API_PREFIX,        // from the shared contract
    wsPath: '/ws',
    timeout: 6,                 // seconds before a REST call counts as failed
    probeTimeout: 2,            // seconds the first call may take before the game decides it is offline
    reconnect: [1, 15],         // seconds before the realtime connection tries again (doubling up to the second value)
    lanRetry: 2,                // seconds before a LAN lobby without the shared connection tries again
    sessionKey: 'skyhoop.session.v1', // localStorage: the guest token
    autostartKey: 'skyhoop.autostart', // sessionStorage: take off right after a reload for a new language
  },

  // The DevPanel of the mocks (development builds only): its key, the coins it adds, the tax debt it sets, the game hours
  // it moves the time on by.
  devPanel: { key: 'F9', coins: 1000, taxDebt: 300, advance: [6, 24] },

  // ── Mocks (development only: the build leaves them out of dist/) ───────────
  // A stand-in for the server on top of shared/fixtures, so the frontend runs without the backend. The server owns
  // these numbers once it is there. Times are seconds of real time; mock game time runs `timeScale` times faster.
  mock: {
    latency: [0.04, 0.2],       // a REST call takes this long
    persist: true,              // keep the mock state in localStorage (the DevPanel resets it)
    storageKey: 'skyhoop.mock.v1',
    timeScale: 60,              // one real second is a game minute: tax due dates, loans, auctions, businesses
    tick: 1,                    // seconds between two rounds of the mock's clock (due dates, bidders, buyers)
    ledgerLength: 60,           // transactions GET /wallet/transactions returns
    // The fake bank adviser (scenarios.json) writes `after` seconds after the first world:join; the quest it closes;
    // reporting or ignoring its chat message in the inbox ends the dialogue at these nodes.
    scam: { scenarioId: 'bank-scam', questId: 'quest-bank-safety', after: 45, endings: { REPORT: 'endReported', IGNORE: 'endIgnored' } },
    loans: { min: 100, max: 20000 },                        // coins one can ask for
    taxes: { filingHours: 12, dueHours: 24, warnHours: 6 },  // game hours: to file a return, to pay, warning before
    crypto: { step: 5, history: 96, floor: 0.01, minFee: 1 }, // seconds between price moves, points kept, lowest price
    // Own offers: a buyer comes with `sellChance` per second, × (fair price / asked price) ^ priceElasticity (at most
    // cheapBoost times more often for a cheap offer).
    market: { minPrice: 1, maxPrice: 100000, sellChance: 0.02, priceElasticity: 3, cheapBoost: 3 },
    auctions: { botDelay: [4, 12], botChance: 0.7, botLimit: 1.6 }, // a bot outbids after this many s, up to this × the start
    business: { settleHours: 6 },                          // game hours between two settlements of a business
    scooterRental: { hourShare: 0.02 },                    // one hour costs this share of the scooter's price (the longest: SCOOTER_RENTAL)
    bots: {
      count: 4, speed: [16, 28], height: [95, 130], emoteEvery: [10, 25], answerRadius: 150, answerDelay: 1.2,
      skins: ['SUNSET', 'MINT', 'NIGHT', 'GOLD', 'DRAGON', 'DEFAULT'], answers: { to: 'WAVE', with: 'WAVE' },
    },
    // Challenges: top speed of a DISCOVERY flight (m/s; a RINGS proof is checked like on the server, shared
    // CHALLENGE_PROOF), the leaderboard.
    challenges: { maxSpeed: 90, boardLength: 10, seedTimes: [38500, 44200, 51800], discoveryQuest: 'quest-dragon' },
    matchmaking: { wait: 4, found: 1 },                    // seconds to match:found; people per team found
    prize: { played: 60, win: 240, goal: 20 },             // gross prize of an ONLINE / LAN match
  },
};

/** Lays the texts of `locale` over CONFIG (the default language when there are none). Returns the language used. */
export function useLocale(locale) {
  const id = TEXTS[locale] ? locale : CONFIG.locale.default;
  applyTexts(CONFIG, TEXTS[id]);
  CONFIG.locale.current = id;
  return id;
}

useLocale(CONFIG.locale.default);
