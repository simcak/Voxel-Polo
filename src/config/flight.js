// Riding: the flight model, drift, collisions, the ground and the controls.
// A part of CONFIG (src/config.js); the same units and rules as there.
export default {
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
    // A deliberate ram (shove) is aimed: it counts with this weight from any direction (a chase from behind too) and
    // knocks the Comet loose from `knockDv` (still never within rules.possession.secure of a catch).
    ram: { weight: 1, knockDv: 5 },
  },

  // Ram a rival: the left mouse button when a rival is under the crosshair and close
  // (and no ball is within reach). A Warden near his goal is never a ram target: that is a foul.
  shove: {
    range: 10,
    cone: 22,                   // degrees around the crosshair
    speed: 34,
    time: 0.3,                  // seconds a ram lasts at least…
    maxTime: 0.8,               // …and at most: until it should reach its target (distance / closing speed)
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
    runFactor: 1.8,             // running on foot (controls.keys.run) is this much faster than walking
    // Parking in the city (controls.keys.park): low (at most maxHeight metres over the ground) and slow (maxSpeed m/s);
    // back on within mountRadius metres of the scooter.
    park: { maxHeight: 3.5, maxSpeed: 7, mountRadius: 3 },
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
    // Linux turns a touchpad off while keys are held ("disable while typing"): when the mouse was moving as keys went
    // down and then stays still for `quietSec` while they are held, a tip explains the cruise key and the setting.
    // `activeSec`: the mouse counts as moving when it moved this recently before the keys went down.
    touchpadHint: { quietSec: 1.2, activeSec: 0.35 },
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
      cruise: ['KeyH'],         // keeps the throttle on without holding it (the back key or a second press ends it)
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
      interact: ['Enter'],      // also: in the arena, sign up for the match, then ready / not ready
      park: ['KeyB'],           // the city: park the scooter and walk; next to it, back on
      run: ['ShiftLeft', 'ShiftRight'], // on foot: run
      // The arena of the city (its panel): pick the role (one key per role, in the order of roles), practise against
      // bots on your own, leave the line-up.
      arenaRoles: ['Digit1', 'Digit2', 'Digit3'],
      arenaPractice: ['Digit4'],
      arenaLeave: ['Digit0'],
    },
  },
};
