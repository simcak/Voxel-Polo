// Match flow: score, rules, teams and the roles of riders.
// A part of CONFIG (src/config.js); the same units and rules as there.
export default {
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
    // A shot on the way (wardens read it, the page marks it for a player in goal): a loose Comet coming at a goal faster
    // than `speed` m/s that reaches its plane (`plane` metres in front of it) within `time` seconds.
    shot: { speed: 4, time: 2.5, plane: 1.5 },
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
      benchTurn: [0.7, 1],      // share of the trip to the bench over which the fouler turns to face the play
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

  // Riding around the city: nobody's team and no role (those are for the arena). `team` and `role` are ids no team or
  // role has; `profile` stands in for the role's numbers (see roles), `kit` for the team's colours (a skin paints
  // the scooter over it).
  roamer: {
    team: 'world',
    role: 'rider',
    profile: { speed: 1, turn: 1, catchRadius: 0, mass: 1 },
    kit: { color: '#4d5a7a', shade: '#353f57', light: '#d3dcf0' },
  },

  // ── Roles ──────────────────────────────────────────────────────────────────
  // speed/turn multiply the flight values. catchRadius 0 = cannot hold the Comet.
  // mass matters in collisions. Optional per-role overrides:
  //   idleSpeed (speed with no throttle; 0 = hovers in place), forwardSpeed (top speed with the throttle instead of
  //   flight.maxSpeed), strafe / climb (multiply flight.strafeSpeed / climbSpeed), grip (instead of flight.grip),
  //   boostRegen (meter per second), boostAxes (boost speeds up the sidestep and the climb by this much instead of
  //   flying at boost speed), reverseSpeed (flies backwards once stopped), drift (false: never drifts),
  //   ownHalfOnly (soft wall at the centre line), tricks (trick key → entry in tricks.list),
  //   axes (which keys move the rider, see controls.axes), missiles (true: collects beacons and fires missiles),
  //   spinShare (share of a spin-out after a missile or a ram this role suffers, see missiles.hit),
  //   goalFrame (true: the sidestep and sideways dives run along the goal line, on the side of the screen the key is,
  //   whichever way the rider looks).
  roles: {
    striker: { icon: 'comet',
      speed: 1.0, turn: 1.0, catchRadius: 2.8, mass: 1.0,
    },
    // The Warden moves in the plane of his goal: W and S lift and drop him, A and D slide him along it (goalFrame),
    // Shift and C bring him out towards where he looks and back (slower). The mouse turns the view and aims his
    // throw-outs. His catch radius is about the reach of his arms: dives (tricks.list.dive*) stretch it.
    warden: { icon: 'goal',
      speed: 0.95, turn: 1.1, catchRadius: 2.6, mass: 1.35, goalFrame: true,
      idleSpeed: 0, forwardSpeed: 14, strafe: 1.6, climb: 1.5, grip: 7, boostAxes: 1.4, drift: false,
      boostRegen: 0.12, reverseSpeed: 11, ownHalfOnly: true,
      spinShare: 0.5,           // a hit knocks him off his line, but a missile alone never leaves the goal empty for long
      axes: { throttle: ['down', 'up'], strafe: ['left', 'right'], lift: ['back', 'forward'] },
      holdTime: 7,              // seconds of protected throw-out after catching the Comet, then it is passed for him
      tricks: { rollLeft: 'diveLeft', rollRight: 'diveRight', backflip: 'diveUp', corkscrew: 'diveDown' },
    },
    gunner: { icon: 'missile',
      speed: 0.97, turn: 1.08, catchRadius: 0, mass: 1.2, missiles: true,
    },
  },
};
