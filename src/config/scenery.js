// Day and night, the graphics quality and the level of detail of the cities, scenery every arena shares.
// A part of CONFIG (src/config.js); the same units and rules as there.
export default {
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
    // the arenas' lamps glow from `off` to `on` (`glow` × as bright as white at night: they bloom).
    floodlight: { color: '#fff3dc', intensity: 1.6, height: 150, spill: 1.15, penumbra: 0.35 },
    lamps: { off: '#5d5a73', on: '#ffe7a8', glow: 3 },
    windows: { color: '#ffcf7a', share: 0.5 }, // lit windows of the cities at night: colour, share of them lit
  },

  // ── Graphics quality and the details of the cities (level of detail) ───────
  // The cities are built plain; close to the camera (quality.*.cityDetail) their houses, walls and towers get windows,
  // doors, shutters, cornices, chimneys, balconies and battlements.
  // Graphics quality (the settings: menu and pause): a level of `levels`, or 'auto', which starts at level `auto.start`
  // (`auto.weakStart` when the name of the graphics chip matches one of `auto.weak`: chips built into the processor)
  // and steps up while the frame rate averaged over `auto.sample` s stays above `auto.up`, down below `auto.down`; a level
  // it had to step down from is not tried again (render/Quality.js).
  // A level: renderScale × min(devicePixelRatio, maxPixelRatio) is how many pixels the 3D world is drawn at per CSS
  // pixel; cityDetail metres round the camera within which houses get windows and doors (0: none, see detail);
  // viewFar × how far the camera and the fog reach; shares of the fans (crowd; crowdDetail: with arms and hair), of
  // graphics.maxParticles (particles),
  // of the stars and the pollen drawn; players × how far the names over other people show (nameTags.radius); riderLod ×
  // the distance beyond which other riders are drawn of their coarser cubes (Game.farDistance); shadows:
  // the size of the sun's shadow map (0: no real shadows); bloom: lights glow; msaa: samples of smooth edges (0: none).
  // From `msaaUntil` pixels per CSS pixel up (a Retina screen) the edges are smooth enough on their own: no msaa there.
  // `legacy`: what older versions stored, as a level now.
  quality: {
    levels: [
      { id: 'low', renderScale: 0.6, maxPixelRatio: 1, cityDetail: 0, viewFar: 0.6, crowd: 0.35, crowdDetail: false, particles: 0.35, stars: 0.4, pollen: 0.25, players: 0.6, riderLod: 0.4, shadows: 0, bloom: false, msaa: 0 },
      { id: 'medium', renderScale: 0.85, maxPixelRatio: 1, cityDetail: 0, viewFar: 0.8, crowd: 0.7, crowdDetail: false, particles: 0.7, stars: 0.7, pollen: 0.6, players: 0.8, riderLod: 0.7, shadows: 1024, bloom: true, msaa: 0 },
      { id: 'high', renderScale: 1, maxPixelRatio: 1.5, cityDetail: 280, viewFar: 1, crowd: 1, crowdDetail: true, particles: 1, stars: 1, pollen: 1, players: 1, riderLod: 1, shadows: 2048, bloom: true, msaa: 4 },
      { id: 'ultra', renderScale: 1, maxPixelRatio: 2, cityDetail: 520, viewFar: 1.25, crowd: 1, crowdDetail: true, particles: 1, stars: 1, pollen: 1, players: 1.3, riderLod: 1, shadows: 4096, bloom: true, msaa: 4 },
    ],
    msaaUntil: 1.75,
    default: 'auto',
    auto: {
      start: 2, weakStart: 0, up: 55, down: 40, sample: 2.5,
      weak: ['intel', 'iris', 'uhd graphics', 'radeon\\(tm\\) graphics', 'radeon graphics', 'vega \\d+ graphics', 'mali', 'adreno', 'powervr', 'swiftshader', 'llvmpipe', 'software'],
    },
    legacy: { base: 'medium', high: 'high', ultra: 'ultra' },
  },

  // The details are built in free flight only, in squares of `chunk` metres when the camera comes within the radius (at
  // most `budget` ms of building per frame) and dropped again beyond the radius × `hysteresis`.
  // A match and the menu draw the land lighter: the ground as fine as in free flight within `ground.near` m of the
  // arena, every row further out `ground.grow` × as wide as the one before. From inside an arena the land is left out
  // while the camera is `sightMargin` m under the lowest sight line over the walls that could still reach it
  // (world/city/Sight.js).
  detail: {
    chunk: 120,
    hysteresis: 1.25,
    budget: 3,
    ground: { near: 800, grow: 1.06 },
    sightMargin: 1,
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
    clouds: { count: 30, minY: 85, maxY: 140, spread: 650, drift: 1.4, every: 0.1 }, // every: seconds between their moves
    pollen: 160,
  },
};
