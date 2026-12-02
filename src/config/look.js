// The look and sound: fans, ads, graphics, the scooter, feedback, camera, palette, audio, UI.
// A part of CONFIG (src/config.js); the same units and rules as there.
export default {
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
    // A player in goal sees where a shot on its way crosses the goal plane (rules.shot): a ring of his catch radius
    // (`ring`: its thickness as a share of it) round a dot of `dot` m that grows by `grow` × as the shot comes, drawn
    // over everything; shots crossing more than `margin` m outside the goal are not marked.
    shotMarker: { ring: 0.2, dot: 0.35, grow: 1.5, segments: 32, opacity: 0.85, margin: 4, renderOrder: 6 },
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
  // (the rider's kit) or a key of `colors`. An `id` lets a part of the garage (garage.parts.*.look) hide it.
  scooter: {
    colors: { seat: '#2b2a3a', metal: '#c4cad4', dark: '#3a3848', nozzle: '#5d5a73', glass: '#33465c' },
    parts: [
      { profile: [[-1.2, -0.72], [-1.2, -0.42], [0.55, -0.42], [1.25, -0.4], [1.75, -0.5], [1.35, -0.7], [-0.95, -0.78]], width: 0.86, at: [0], color: 'team' }, // hull
      { size: [0.88, 0.04, 1.7], at: [0, -0.42, -0.3], color: 'teamLight' },              // deck stripe
      { size: [0.38, 0.38, 1.25], at: [0, -0.23, -0.35], color: 'seat' },                 // seat
      { id: 'cowl', profile: [[0.28, -0.42], [0.28, -0.08], [0.75, -0.12], [1.5, -0.42]], width: 0.62, at: [0], color: 'teamShade' },
      { size: [0.5, 0.16, 0.05], at: [0, 0.0, 0.82], color: 'glass' },                    // windscreen
      { size: [0.1, 0.34, 0.1], at: [0, 0.07, 0.68], color: 'dark' },                     // steering column
      { size: [0.76, 0.06, 0.07], at: [0, 0.24, 0.72], color: 'metal' },                  // handlebar…
      { size: [0.13, 0.08, 0.09], at: [0.33, 0.24, 0.72], color: 'dark', mirror: true },  // …and its grips
      { size: [0.12, 0.1, 1.5], at: [0.58, -0.56, -0.05], color: 'dark', mirror: true },  // missile rails
      { id: 'thrusters', cylinder: 0.15, length: 0.45, axis: 'z', at: [0.24, -0.56, -1.3], color: 'metal', mirror: true },   // rear thrusters…
      { id: 'nozzles', cylinder: 0.17, length: 0.06, axis: 'z', at: [0.24, -0.56, -1.55], color: 'nozzle', mirror: true }, // …their nozzles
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
    // Skins picked in the garage (ids: SKIN_IDS in src/rules/kits.js; DEFAULT = the team kit). They paint
    // the scooter only and change nothing else. `colors` repaints parts of `colors` above.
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
    spin: 14,                   // rad/s a spun-out rider whirls round at the start (it unwinds to a stop as control returns)
    catchPull: 0.12,            // seconds a caught Comet takes to fly into the hand (drawn only: the catch is at once)
  },

  // Purely cosmetic reactions to game events (core/feedback.js). Particle bursts: { count, speed (m/s), life (s),
  // gravity }; bump and solidBump grow with the strength of the hit (m/s): count + strength × countPerDv (at most
  // maxCount), speed + strength × speedPerDv. Camera shakes; sounds of others are heard within hearRadius metres.
  feedback: {
    hearRadius: 55,
    goodTyping: 0.7,            // typing quality that sounds good
    shake: { missileFire: 0.25, missileHit: 1.3, hitConfirm: 0.35, fall: 1.2, perDv: 1 / 12 },
    // A spin-out you caused (hit) or suffered (hurt) kicks the field of view by this many degrees for a moment.
    punch: { hit: -5, hurt: 8 },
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
    // stars over a fallen or spun-out rider (a second); the flying Comet above minSpeed m/s.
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
    punchDecay: 9,              // how fast a field-of-view kick (feedback.punch) settles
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
    alert: '#b8322b',           // danger behind small HUD text (paper on it passes WCAG AA, on `danger` it would not)
    // The tips in the corner (src/ui/Toasts.js) in the light and the dark theme, WCAG AA contrast against `surface`.
    light: { surface: '#fffaf0', text: '#1f1d2b', textSoft: '#4a475c', border: '#2b2a3a', focus: '#1f5fbf', warning: '#8a5a00' },
    dark: { surface: '#1f1d2b', text: '#f5f1e8', textSoft: '#c9c4d6', border: '#0e0d14', focus: '#8fc1ff', warning: '#ffcf66' },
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
    flyCode: 'iddqd',           // typed on the end screen of an arena with a city: a free flight round it (a secret)
    // The map of the city on the HUD in free flight: one picture of the whole map at `metresPerPixel`, its ground
    // sampled every `sample` pixels and smoothed, darker up the hills (`hillShade` per `hillStep` metres, at most
    // `hillShadeMax`). It shows `radius` metres round you on `size` px, north up (its letter `northSize` px, bold). Its own high-contrast colours, the same in every city: ground and town darker than the
    // scenery, houses and landmarks with an edge, water filled, the arena strong.
    cityMap: {
      size: 176, radius: 420, metresPerPixel: 3, hillShade: 0.12, hillStep: 15, hillShadeMax: 0.55, sample: 4, northSize: 12, northWeight: 700,
      colors: {
        ground: '#8eab5c', town: '#c7ad7b', plaza: '#ddd6c6', house: '#a2603e', houseEdge: '#5c3523', wall: '#5b4e3f',
        landmark: '#f6eedc', landmarkEdge: '#2b2a3a', water: '#4e9fd3', waterEdge: '#2b6593', arena: '#e9a21b', arenaEdge: '#2b2a3a',
      },
    },
    // Everything that is read rather than glanced at (menus, guides, hints, tips) uses a highly legible font; the pixel
    // fonts stay for big titles and HUD numbers. Base sizes in px (WCAG: at least 16), scaled by the player's font size
    // (settings.fontScale, one of `steps`, in the settings).
    fontRead: "'Atkinson Hyperlegible Next', 'Atkinson Hyperlegible', 'Lexend', 'Segoe UI', system-ui, sans-serif",
    fontSize: { base: 16, small: 14 },
    fontScale: { default: 1, steps: [0.9, 1, 1.15, 1.3] },
    // Colours of the tips: 'auto' follows the system (prefers-color-scheme). See palette.light / palette.dark.
    themes: { default: 'auto', list: ['auto', 'light', 'dark'] },
    // The sliders of the settings (menu and pause): mouse sensitivity (degrees per pixel) and volume.
    settingsRanges: { sensitivity: { min: 0.03, max: 0.35, step: 0.01 }, volume: { min: 0, max: 1, step: 0.05 } },
  },
};
