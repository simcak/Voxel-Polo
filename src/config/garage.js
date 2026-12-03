// The garage: the parts of the scooter a player picks (bots too) and what they change.
// A part of CONFIG (src/config.js); the same units and rules as there. Names and descriptions are in src/texts/.
export default {
  garage: {
    slots: ['engine', 'body', 'wings'],
    // What a part changes, in pips: each pip multiplies the stat by 1 + perPip (−1 pip: 1 − perPip).
    //   speed: the top speed (idle, throttle, boost) · accel: how fast you get there (braking stays) · handling: grip,
    //   sidestep and climb, how hard a drift carves, how fast a bot turns · boost: how long the meter lasts and how fast
    //   it fills, how long a mini-turbo lasts · weight: mass in collisions, and how little a knock throws you.
    stats: ['speed', 'accel', 'handling', 'boost', 'weight'],
    perPip: { speed: 0.03, accel: 0.1, handling: 0.08, boost: 0.12, weight: 0.1 },
    maxPips: 3,                 // a stat over all the parts stays within ±maxPips
    // Balance: the pips of every part add up to 0 and one part moves one stat by at most `partPips`
    // (src/test/gear.test.js). Something better always costs something else.
    partPips: 2,
    // The first part of each slot is the stock one. `look` changes the model: `hide` parts of scooter.parts by id,
    // `add` shapes like those of scooter.parts (src/config/models.js; colours too).
    parts: {
      engine: {
        stock: { pips: {} },
        turbo: {
          pips: { speed: 2, accel: -1, boost: -1 },
          look: {
            hide: ['thrusters', 'nozzles'],
            add: [
              { tube: 0.2, length: 0.5, axis: 'z', at: [0.24, -0.56, -1.3], color: 'metal', mirror: true },
              { tube: 0.215, length: 0.04, axis: 'z', at: [0.24, -0.56, -1.14], color: 'teamShade', mirror: true },
              { tube: 0.215, length: 0.04, axis: 'z', at: [0.24, -0.56, -1.3], color: 'dark', mirror: true },
              { tube: 0.215, length: 0.04, axis: 'z', at: [0.24, -0.56, -1.46], color: 'teamShade', mirror: true },
              { tube: 0.23, tip: 0.25, length: 0.1, axis: 'z', at: [0.24, -0.56, -1.58], color: 'teamShade', mirror: true },
              { tube: 0.15, length: 0.08, axis: 'z', at: [0.24, -0.56, -1.61], cut: true, mirror: true },
              { tube: 0.15, length: 0.03, axis: 'z', at: [0.24, -0.56, -1.55], color: 'jet', mirror: true },
            ],
          },
        },
        sprint: {
          pips: { accel: 2, speed: -1, boost: -1 },
          look: {
            add: [
              { tube: 0.09, length: 0.4, axis: 'z', at: [0.15, -0.3, -1.25], color: 'nozzle', mirror: true },
              { tube: 0.05, length: 0.04, axis: 'z', at: [0.15, -0.3, -1.44], color: 'jet', mirror: true },
            ],
          },
        },
        tank: {
          pips: { boost: 2, speed: -1, accel: -1 },
          look: {
            add: [
              { tube: 0.16, length: 0.5, axis: 'x', at: [0, -0.28, -1.05], color: 'teamLight' },
              { tube: 0.17, length: 0.04, axis: 'x', at: [0.25, -0.28, -1.05], color: 'chrome', mirror: true },
              { box: [0.06, 0.06, 0.06], at: [0, -0.12, -1.05], color: 'screen' },
            ],
          },
        },
      },
      body: {
        stock: { pips: {} },
        armour: {
          pips: { weight: 2, accel: -1, handling: -1 },
          look: {
            add: [
              { box: [0.08, 0.3, 1.6], at: [0.5, -0.6, 0.1], color: 'dark', mirror: true },
              { box: [0.09, 0.04, 1.61], at: [0.5, -0.5, 0.1], color: 'teamShade', paint: true, mirror: true },
              { box: [0.1, 0.05, 0.05], at: [0.5, -0.66, 0.6], color: 'chrome', mirror: true },
              { box: [0.1, 0.05, 0.05], at: [0.5, -0.66, 0.1], color: 'chrome', mirror: true },
              { box: [0.1, 0.05, 0.05], at: [0.5, -0.66, -0.4], color: 'chrome', mirror: true },
            ],
          },
        },
        light: {
          pips: { accel: 1, handling: 1, weight: -2 },
          look: {
            hide: ['cowl'],
            add: [
              { profile: [[0.28, -0.42], [0.28, -0.2], [1.3, -0.42]], width: 0.3, at: [0], color: 'teamShade' },
              { box: [0.08, 0.06, 0.08], at: [0, -0.36, 1.2], color: 'headlight', paint: true },
            ],
          },
        },
        arrow: {
          pips: { speed: 1, weight: -1 },
          look: {
            add: [
              { profile: [[1.6, -0.5], [2.2, -0.56], [1.6, -0.64]], width: 0.3, at: [0], color: 'teamLight' },
              { box: [0.32, 0.03, 0.4], at: [0, -0.56, 1.85], color: 'teamShade', paint: true },
            ],
          },
        },
      },
      wings: {
        stock: { pips: {} },
        fins: {
          pips: { handling: 2, speed: -1, boost: -1 },
          look: {
            add: [
              { box: [0.5, 0.05, 0.35], at: [0.6, -0.5, -1.0], color: 'teamShade', mirror: true },
              { box: [0.06, 0.12, 0.3], at: [0.84, -0.46, -1.0], color: 'teamLight', mirror: true },
            ],
          },
        },
        glider: {
          pips: { boost: 1, handling: 1, accel: -1, weight: -1 },
          look: {
            add: [
              { box: [0.9, 0.04, 0.45], at: [0.85, -0.45, -0.1], color: 'teamLight', mirror: true },
              { box: [0.5, 0.05, 0.08], at: [0.75, -0.45, 0.1], color: 'teamShade', paint: true, mirror: true },
              { box: [0.06, 0.06, 0.1], at: [1.3, -0.45, -0.1], color: 'tailLight', mirror: true },
            ],
          },
        },
        spoiler: {
          pips: { handling: 1, weight: 1, speed: -1, boost: -1 },
          look: {
            add: [
              { box: [0.9, 0.05, 0.22], at: [0, 0, -1.15], color: 'dark' },
              { box: [0.91, 0.02, 0.06], at: [0, 0.02, -1.06], color: 'teamLight', paint: true },
              { box: [0.05, 0.4, 0.08], at: [0.35, -0.2, -1.15], color: 'dark', mirror: true },
            ],
          },
        },
      },
    },
    // Bots by level (ai.levels.*.gear): 'stock' parts, the `presets` of their role, or 'random' parts.
    presets: {
      striker: { engine: 'turbo', body: 'arrow', wings: 'fins' },
      warden: { engine: 'tank', body: 'armour', wings: 'spoiler' },
      gunner: { engine: 'sprint', body: 'light', wings: 'glider' },
    },
    // The turning scooter in the garage (src/render/ScooterPreview.js): degrees per second, camera distance and height
    // (metres of the model), the pixel ratio it renders at. The pictures of the tiles (`thumb`: width and height in
    // pixels) show the scooter alone, looked at in `target` (model metres) from `views` of each step of the garage:
    // `yaw` degrees round it (0 = from the front), `pitch` degrees above it, `distance` metres away, so the part you
    // pick is in sight.
    preview: {
      spin: 40, distance: 5.4, height: 1.5, pixelRatio: 1,
      thumb: [176, 112],
      target: [0, -0.45, 0.2],
      views: {
        skin: { yaw: 35, pitch: 16, distance: 3.9 },
        engine: { yaw: 140, pitch: 18, distance: 5.4 },
        body: { yaw: 90, pitch: 6, distance: 4.3 },
        wings: { yaw: 40, pitch: 50, distance: 4.6 },
      },
    },
  },
};
