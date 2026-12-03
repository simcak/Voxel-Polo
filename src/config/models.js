// The models: how the riders, their scooters and the balls look. A part of CONFIG (src/config.js).
//
// Every model is a list of shapes that src/render/voxels.js paints into small cubes (voxels):
//   { box: [w, h, d], at: [x, y, z] }   { ball: [rx, ry, rz], at }   { tube: r, length, axis, at, tip? }
//   { profile: [[z, y], …], width, at: [x] }
// plus `color` (a name: see the colours of each model), and optionally mirror (a copy at −x), paint (only recolours
// what is there: stripes, numbers), cut (removes cubes), id (so a role or a garage part can hide it), part (a piece
// the code moves). Metres, +x is the rider's left, +y up, +z forward. Later shapes paint over earlier ones.
// See the models while you edit them: `npm run dev` → http://localhost:5173/viewer.html
export default {
  // ── Voxels ─────────────────────────────────────────────────────────────────
  // size: metres per cube of each kind of model (before graphics.riderScale; smaller cubes: more detail, longer to
  // build and more to draw); ao: how much darker a corner gets per cube round it;
  // jitter: how much each cube's shade differs from its neighbours (0 = flat colours). roughness and metalness of the
  // lit cubes; glow cubes shine with their own `glow` (× graphics.glow).
  // far: a rider further from the camera than where a scooter's cube of `scale` × its size covers `pixels` pixels is
  // drawn of such bigger cubes (the same look, about a quarter of the triangles); back to the small ones within
  // `hysteresis` × that distance.
  voxels: {
    size: { rider: 0.03, scooter: 0.04, ball: 0.03 }, ao: 0.17, jitter: 0.04, roughness: 0.62, metalness: 0.05,
    far: { scale: 2, pixels: 1.2, hysteresis: 0.85 },
  },

  // ── Riders ─────────────────────────────────────────────────────────────────
  // The skeleton (metres): where each joint sits in its parent, and how long the limbs are. The poses that move the
  // joints are in src/render/riderPoses.js. Left limbs are listed; the right ones are mirrored.
  rider: {
    skeleton: {
      hips: [0, 0.08, 0],       // on the seat
      spine: [0, 0.12, 0],      // on the seat
      head: [0, 0.6, 0],        // on the spine
      shoulder: [0.3, 0.5, 0],  // on the spine
      hip: [0.13, 0, 0],        // on the hips
      cape: [0, 0.52, -0.15],   // on the spine
      upperArm: 0.27, foreArm: 0.25, thigh: 0.42, shin: 0.38,
    },
    // Colours by name. kit, kitLight, kitShade (the team's kit, wardens have their own), skin and hair (one of
    // palette.skin and palette.hair) come from the game; a colour may also name another one ('hair').
    // { color, glow } shines.
    colors: {
      pants: '#3d3a52', boots: '#2b2a3a', sole: '#f5f1e8', lace: '#f5f1e8', belt: '#2b2a3a', metal: '#d9dee6',
      pad: '#55516d', glove: '#2b2a3a', ink: '#1f1d2b', white: '#ffffff', brow: 'hair', mouth: '#7a3b33',
      cheek: '#f09a8a', strap: '#2b2a3a', lens: '#9fdcff', cage: '#e3e7ee', dark: '#2b2a3a', accent: '#f2b33d',
      visor: { color: '#5ff2ff', glow: 2.2 }, led: { color: '#ff4f4f', glow: 3 },
    },
    // The shapes of each body part, in the joint's own space (a limb hangs down from its joint, along −y).
    parts: {
      head: [
        { box: [0.13, 0.08, 0.13], at: [0, 0.03, 0], color: 'skin' },                                    // neck
        { box: [0.3, 0.3, 0.28], at: [0, 0.2, 0], color: 'skin' },                                       // skull…
        { ball: [0.175, 0.175, 0.165], at: [0, 0.2, 0], color: 'skin' },                                 // …rounded
        { box: [0.04, 0.08, 0.06], at: [0.165, 0.19, -0.01], color: 'skin', mirror: true },               // ears
        { box: [0.05, 0.06, 0.05], at: [0, 0.16, 0.165], color: 'skin' },                                // nose
        { box: [0.07, 0.07, 0.05], at: [0.075, 0.21, 0.15], color: 'white', paint: true, mirror: true },  // eyes…
        { box: [0.035, 0.05, 0.05], at: [0.075, 0.205, 0.155], color: 'ink', paint: true, mirror: true }, // …pupils
        { box: [0.08, 0.025, 0.05], at: [0.075, 0.255, 0.15], color: 'brow', paint: true, mirror: true }, // brows
        { box: [0.09, 0.025, 0.05], at: [0, 0.1, 0.15], color: 'mouth', paint: true },
        { box: [0.035, 0.03, 0.05], at: [0.12, 0.14, 0.13], color: 'cheek', paint: true, mirror: true },
        { id: 'hair', ball: [0.185, 0.12, 0.18], at: [0, 0.31, -0.01], color: 'hair' },
        { id: 'hair', box: [0.34, 0.22, 0.08], at: [0, 0.24, -0.13], color: 'hair' },
        { id: 'hair', box: [0.3, 0.05, 0.06], at: [0, 0.335, 0.13], color: 'hair' },                    // fringe
      ],
      spine: [
        { box: [0.36, 0.22, 0.24], at: [0, 0.16, 0], color: 'kit' },                                     // waist
        { box: [0.44, 0.3, 0.27], at: [0, 0.4, 0], color: 'kit' },                                       // chest
        { ball: [0.1, 0.09, 0.12], at: [0.2, 0.5, 0], color: 'kitShade', mirror: true },                  // shoulders
        { box: [0.06, 0.44, 0.3], at: [0.2, 0.3, 0], color: 'kitShade', paint: true, mirror: true },       // side panels
        { box: [0.46, 0.06, 0.3], at: [0, 0.45, 0], color: 'kitLight', paint: true },                    // chest stripe
        { box: [0.22, 0.05, 0.2], at: [0, 0.56, 0], color: 'kitLight' },                                 // collar
        { box: [0.4, 0.06, 0.27], at: [0, 0.07, 0], color: 'belt' },
        { box: [0.08, 0.06, 0.03], at: [0, 0.07, 0.14], color: 'metal' },                                // buckle
      ],
      upperArm: [
        { box: [0.14, 0.28, 0.14], at: [0, -0.13, 0], color: 'kitShade' },
        { box: [0.15, 0.04, 0.15], at: [0, -0.22, 0], color: 'kitLight', paint: true },                  // sleeve band
      ],
      foreArm: [
        { box: [0.12, 0.24, 0.12], at: [0, -0.12, 0], color: 'kit' },
        { ball: [0.07, 0.06, 0.07], at: [0, -0.01, -0.03], color: 'pad' },                               // elbow pad
        { id: 'glove', box: [0.13, 0.06, 0.13], at: [0, -0.25, 0], color: 'glove' },                     // cuff
        { id: 'glove', box: [0.12, 0.12, 0.13], at: [0, -0.33, 0], color: 'glove' },                     // hand
        { id: 'glove', box: [0.04, 0.07, 0.05], at: [0.07, -0.3, 0.04], color: 'glove' },                // thumb
      ],
      thigh: [
        { box: [0.17, 0.42, 0.18], at: [0, -0.21, 0], color: 'pants' },
        { box: [0.04, 0.4, 0.19], at: [0.075, -0.21, 0], color: 'kit', paint: true },                    // side stripe
      ],
      shin: [
        { box: [0.15, 0.36, 0.16], at: [0, -0.18, 0], color: 'pants' },
        { box: [0.16, 0.14, 0.06], at: [0, -0.07, 0.08], color: 'pad' },                                  // knee pad
        { box: [0.18, 0.16, 0.28], at: [0, -0.39, 0.05], color: 'boots' },
        { box: [0.19, 0.04, 0.3], at: [0, -0.475, 0.05], color: 'sole' },
        { box: [0.08, 0.1, 0.05], at: [0, -0.35, 0.18], color: 'lace', paint: true },
      ],
      cape: [
        { id: 'cape', box: [0.4, 0.62, 0.03], at: [0, -0.31, 0], color: 'kit' },
        { id: 'cape', box: [0.41, 0.06, 0.04], at: [0, -0.55, 0], color: 'kitLight', paint: true },
      ],
    },
    // The jersey number: on the back (`pixel`: metres per pixel of the 3×5 digit, `at`: the middle of the digit) and
    // small on the chest.
    numbers: [
      { at: [0, 0.27, -0.135], pixel: 0.06, color: 'kitLight', face: -1 },
      { at: [-0.11, 0.33, 0.135], pixel: 0.03, color: 'kitLight', face: 1 },
    ],
    // What each role wears over that: `hide` shapes by id, `add` shapes to a part, `colors` change colours.
    roles: {
      striker: {
        hide: ['cape'],
        colors: { glove: 'ink' },
        add: {
          head: [
            { ball: [0.19, 0.13, 0.185], at: [0, 0.3, -0.015], color: 'kit' },                         // flight cap
            { box: [0.06, 0.14, 0.11], at: [0.17, 0.17, -0.02], color: 'kit', mirror: true },             // ear flaps
            { box: [0.42, 0.04, 0.42], at: [0, 0.3, 0], color: 'strap', paint: true },                    // goggle strap
            { tube: 0.055, length: 0.05, axis: 'z', at: [0.075, 0.31, 0.17], color: 'metal', mirror: true }, // goggles
            { tube: 0.035, length: 0.03, axis: 'z', at: [0.075, 0.31, 0.19], color: 'lens', mirror: true },
          ],
          spine: [{ box: [0.27, 0.07, 0.25], at: [0, 0.575, 0], color: 'kitLight' }],                  // scarf
          cape: [
            { box: [0.14, 0.5, 0.03], at: [0.06, -0.25, 0], color: 'kitLight' },                         // scarf ends
            { box: [0.15, 0.04, 0.04], at: [0.06, -0.2, 0], color: 'kit', paint: true },
            { box: [0.15, 0.04, 0.04], at: [0.06, -0.38, 0], color: 'kit', paint: true },
          ],
        },
      },
      warden: {
        hide: ['hair', 'glove', 'cape'],
        add: {
          head: [
            { ball: [0.205, 0.205, 0.19], at: [0, 0.22, -0.035], color: 'kitShade' },                   // helmet
            { box: [0.44, 0.05, 0.44], at: [0, 0.36, 0], color: 'kitLight', paint: true },
            { box: [0.06, 0.44, 0.44], at: [0, 0.22, -0.02], color: 'kitLight', paint: true },
            { box: [0.32, 0.025, 0.025], at: [0, 0.13, 0.2], color: 'cage' },                            // face cage
            { box: [0.32, 0.025, 0.025], at: [0, 0.22, 0.2], color: 'cage' },
            { box: [0.025, 0.2, 0.025], at: [0.06, 0.17, 0.2], color: 'cage', mirror: true },
            { box: [0.025, 0.025, 0.08], at: [0.15, 0.13, 0.165], color: 'cage', mirror: true },
            { box: [0.025, 0.025, 0.08], at: [0.15, 0.22, 0.165], color: 'cage', mirror: true },
          ],
          spine: [
            { ball: [0.15, 0.1, 0.17], at: [0.22, 0.53, 0], color: 'kitShade', mirror: true },           // shoulder pads
            { box: [0.32, 0.04, 0.35], at: [0.22, 0.56, 0], color: 'kitLight', paint: true, mirror: true },
            { box: [0.38, 0.32, 0.05], at: [0, 0.34, 0.145], color: 'kitLight' },                         // chest plate
            { box: [0.39, 0.03, 0.06], at: [0, 0.27, 0.145], color: 'kitShade', paint: true },
            { box: [0.39, 0.03, 0.06], at: [0, 0.41, 0.145], color: 'kitShade', paint: true },
          ],
          foreArm: [
            { box: [0.16, 0.06, 0.16], at: [0, -0.25, 0], color: 'kitShade' },                           // cuff
            { box: [0.22, 0.22, 0.2], at: [0, -0.37, 0.01], color: 'accent' },                           // catching glove
            { box: [0.23, 0.05, 0.21], at: [0, -0.43, 0.01], color: 'kitShade', paint: true },
            { box: [0.06, 0.1, 0.08], at: [0.12, -0.33, 0.06], color: 'accent' },                        // thumb
          ],
          shin: [
            { box: [0.21, 0.42, 0.08], at: [0, -0.18, 0.1], color: 'kitLight' },                          // leg pads
            { box: [0.22, 0.03, 0.09], at: [0, -0.08, 0.1], color: 'kitShade', paint: true },
            { box: [0.22, 0.03, 0.09], at: [0, -0.2, 0.1], color: 'kitShade', paint: true },
          ],
        },
      },
      gunner: {
        hide: ['cape'],
        colors: { glove: 'kitLight' },
        add: {
          head: [
            { ball: [0.19, 0.11, 0.185], at: [0, 0.32, -0.01], color: 'kitShade' },                     // cap…
            { box: [0.28, 0.03, 0.15], at: [0, 0.3, 0.2], color: 'kitShade' },                           // …its peak
            { tube: 0.065, length: 0.05, axis: 'x', at: [0.185, 0.2, 0], color: 'ink', mirror: true },    // headset
            { box: [0.025, 0.025, 0.15], at: [-0.195, 0.13, 0.07], color: 'ink' },                        // microphone
            { box: [0.04, 0.04, 0.04], at: [-0.18, 0.12, 0.15], color: 'led' },
            { box: [0.3, 0.055, 0.035], at: [0, 0.215, 0.18], color: 'visor' },                           // HUD visor
          ],
          spine: [
            { box: [0.32, 0.32, 0.12], at: [0, 0.34, -0.19], color: 'dark' },                             // radar pack
            { box: [0.24, 0.06, 0.13], at: [0, 0.42, -0.19], color: 'kit', paint: true },
            { box: [0.025, 0.3, 0.025], at: [0.1, 0.62, -0.2], color: 'metal' },                          // antenna
            { box: [0.045, 0.045, 0.045], at: [0.1, 0.78, -0.2], color: 'led' },
          ],
        },
      },
    },
  },

  // ── Jet scooter ────────────────────────────────────────────────────────────
  // The racing jet scooter every rider sits on, like a jet ski with thrusters (+z forward, y up from the seat).
  // Colours: team | teamLight | teamShade (the rider's kit or the skin) | jet (the light kit colour, glowing) or a
  // key of `colors`. An `id` lets a part of the garage (garage.parts.*.look) hide it. `part: 'bars'` turns with the
  // steering round `pivots.bars`, `part: 'rudder'` with the turning round `pivots.rudder` (`turn`: degrees at most,
  // reached at `full` degrees per second of turning).
  scooter: {
    colors: {
      seat: '#2b2a3a', metal: '#c4cad4', dark: '#3a3848', nozzle: '#5d5a73', glass: '#5b7fa6', chrome: '#eef2f7',
      rubber: '#1f1d2b', stitch: '#8a86a3', panel: '#1f1d2b',
      headlight: { color: '#fff6d8', glow: 2.2 }, tailLight: { color: '#ff3b3b', glow: 2.2 }, screen: { color: '#6ff0ff', glow: 1.6 },
    },
    jetGlow: 2,               // how bright the glowing rings of the jets are (the light kit colour)
    pivots: { bars: [0, 0.07, 0.68], rudder: [0, -0.42, -1.05] },
    turn: { bars: 22, rudder: 30, full: 70 },
    parts: [
      // Hull: the keel seen from the side, with long round side pods
      { profile: [[-1.2, -0.72], [-1.2, -0.42], [0.55, -0.42], [1.25, -0.4], [1.75, -0.5], [1.35, -0.7], [-0.95, -0.78]], width: 0.62, at: [0], color: 'team' },
      { ball: [0.17, 0.16, 1.45], at: [0.33, -0.6, 0.05], color: 'teamShade', mirror: true },
      { box: [0.08, 0.04, 2.5], at: [0.47, -0.54, 0.05], color: 'teamLight', paint: true, mirror: true },   // pod stripe
      { box: [1.2, 0.7, 0.02], at: [0, -0.6, 0.95], color: 'panel', paint: true },                         // panel lines
      { box: [1.2, 0.7, 0.02], at: [0, -0.6, -0.85], color: 'panel', paint: true },
      { box: [0.08, 0.05, 3.2], at: [0.2, -0.42, 0.2], color: 'teamLight', paint: true, mirror: true },     // racing stripes
      // Seat with stitching and a hump at the back
      { box: [0.38, 0.16, 1.05], at: [0, -0.32, -0.38], color: 'seat' },
      { ball: [0.19, 0.08, 0.52], at: [0, -0.25, -0.38], color: 'seat' },
      { box: [0.4, 0.3, 0.02], at: [0, -0.25, -0.62], color: 'stitch', paint: true },
      { box: [0.4, 0.3, 0.02], at: [0, -0.25, -0.38], color: 'stitch', paint: true },
      { box: [0.4, 0.3, 0.02], at: [0, -0.25, -0.14], color: 'stitch', paint: true },
      { box: [0.34, 0.14, 0.12], at: [0, -0.19, -0.92], color: 'teamShade' },
      // Fairing over the nose, its vents, headlights and the dashboard
      { id: 'cowl', profile: [[0.28, -0.42], [0.28, -0.08], [0.75, -0.12], [1.5, -0.42]], width: 0.62, at: [0], color: 'teamShade' },
      { id: 'cowl', box: [0.64, 0.04, 0.04], at: [0, -0.22, 0.55], color: 'teamLight', paint: true },
      { id: 'cowl', box: [0.04, 0.03, 0.22], at: [0.31, -0.2, 0.7], color: 'panel', paint: true, mirror: true },
      { id: 'cowl', box: [0.04, 0.03, 0.22], at: [0.31, -0.28, 0.75], color: 'panel', paint: true, mirror: true },
      { id: 'cowl', box: [0.04, 0.03, 0.22], at: [0.31, -0.36, 0.8], color: 'panel', paint: true, mirror: true },
      { id: 'cowl', box: [0.12, 0.08, 0.12], at: [0.15, -0.36, 1.37], color: 'headlight', paint: true, mirror: true },
      { box: [0.22, 0.04, 0.1], at: [0, -0.07, 0.48], color: 'screen' },
      { profile: [[0.68, -0.1], [0.86, 0.13], [0.92, 0.13], [0.75, -0.13]], width: 0.5, at: [0], color: 'glass' }, // windscreen
      // Steering (turns with the rider's steering)
      { part: 'bars', box: [0.08, 0.32, 0.08], at: [0, 0.07, 0.68], color: 'dark' },
      { part: 'bars', box: [0.78, 0.05, 0.05], at: [0, 0.24, 0.72], color: 'chrome' },
      { part: 'bars', box: [0.14, 0.08, 0.08], at: [0.33, 0.24, 0.72], color: 'rubber', mirror: true },
      { part: 'bars', box: [0.1, 0.02, 0.06], at: [0.24, 0.21, 0.79], color: 'metal', mirror: true },
      { part: 'bars', box: [0.02, 0.1, 0.02], at: [0.28, 0.3, 0.72], color: 'chrome', mirror: true },
      { part: 'bars', box: [0.11, 0.06, 0.03], at: [0.3, 0.37, 0.72], color: 'dark', mirror: true },
      { part: 'bars', box: [0.09, 0.04, 0.03], at: [0.3, 0.37, 0.735], color: 'glass', paint: true, mirror: true },
      // Footrests and the missile rails with their clamps
      { box: [0.14, 0.03, 0.24], at: [0.42, -0.43, 0.25], color: 'metal', mirror: true },
      { box: [0.12, 0.1, 1.5], at: [0.58, -0.56, -0.05], color: 'dark', mirror: true },
      { box: [0.14, 0.12, 0.06], at: [0.58, -0.56, 0.5], color: 'metal', mirror: true },
      { box: [0.14, 0.12, 0.06], at: [0.58, -0.56, -0.6], color: 'metal', mirror: true },
      // Rear thrusters with rings, intakes and glowing nozzles
      { id: 'thrusters', tube: 0.15, length: 0.45, axis: 'z', at: [0.24, -0.56, -1.3], color: 'metal', mirror: true },
      { id: 'thrusters', tube: 0.165, length: 0.04, axis: 'z', at: [0.24, -0.56, -1.2], color: 'dark', mirror: true },
      { id: 'thrusters', tube: 0.165, length: 0.04, axis: 'z', at: [0.24, -0.56, -1.4], color: 'dark', mirror: true },
      { id: 'nozzles', tube: 0.17, tip: 0.19, length: 0.1, axis: 'z', at: [0.24, -0.56, -1.56], color: 'nozzle', mirror: true },
      { id: 'nozzles', tube: 0.11, length: 0.08, axis: 'z', at: [0.24, -0.56, -1.59], cut: true, mirror: true },
      { id: 'nozzles', tube: 0.11, length: 0.03, axis: 'z', at: [0.24, -0.56, -1.53], color: 'jet', mirror: true },
      // Lift jets under the hull, glowing underneath
      { tube: 0.17, length: 0.08, axis: 'y', at: [0, -0.8, 0.75], color: 'dark' },
      { tube: 0.17, length: 0.08, axis: 'y', at: [0, -0.8, -0.6], color: 'dark' },
      { tube: 0.11, length: 0.03, axis: 'y', at: [0, -0.84, 0.75], color: 'jet' },
      { tube: 0.11, length: 0.03, axis: 'y', at: [0, -0.84, -0.6], color: 'jet' },
      // Tail fin (a rudder that turns) with a tail light
      { part: 'rudder', profile: [[-1.2, -0.42], [-1.3, -0.04], [-1.16, -0.04], [-0.82, -0.42]], width: 0.06, at: [0], color: 'teamLight' },
      { part: 'rudder', box: [0.08, 0.04, 0.4], at: [0, -0.2, -1.1], color: 'team', paint: true },
      { part: 'rudder', box: [0.08, 0.05, 0.08], at: [0, -0.04, -1.25], color: 'tailLight' },
      { box: [0.3, 0.05, 0.04], at: [0, -0.52, -1.21], color: 'tailLight', paint: true },
    ],
    // The flames of the jets (in the light team colour): the rear ones from `rear` (nozzle exits) backwards, growing
    // from length[0] (idle) to length[1] (full throttle) and length[2] (boost); the lift jets downwards from `lift`.
    // A flame is a white-hot core (`core` colour, `coreLength` of the flame) in a plume of the kit colours, each a stack
    // of `cubes` glowing cubes (brightness `glow`, `opacity`); it turns `spin` rad/s round its axis and crackles.
    jets: {
      rear: [[0.24, -0.56, -1.6], [-0.24, -0.56, -1.6]],
      lift: [[0, -0.86, 0.75], [0, -0.86, -0.6]],
      radius: 0.13,
      length: [0.25, 0.9, 1.9],
      liftLength: [0.3, 0.8],
      flicker: 0.12,            // share the flames flicker by…
      flickerSpeed: 37,         // …this fast (rad/s); spluttering after a botched rocket start, they pulse at stallSpeed
      stallSpeed: 23,
      opacity: 0.78,
      cubes: 6, core: '#fffbe6', coreLength: 0.55, glow: 1.5, spin: 9,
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

  // ── Balls ──────────────────────────────────────────────────────────────────
  // The Comet: a red ball with glowing seams (its radius is balls.comet.radius). A missile (its sizes are
  // missiles.look): body, nose, fins in the team colour, a glowing nozzle. Colours as above; `team` is the team's.
  ballModels: {
    comet: {
      colors: { comet: '#e5534b', shade: '#b8322b', seam: { color: '#fff1dd', glow: 2.4 } },
      seam: 0.05,               // width of a seam (m)
      patches: 0.32,            // size of the darker patches between the seams (share of the radius)
      // The seams pulse `pulse` rad/s by up to `pulseShare` while the Comet is free, and burn up to `fastShare`
      // brighter at balls.comet.glowSpeed.
      pulse: 5, pulseShare: 0.5, fastShare: 0.8,
    },
    missile: {
      colors: { body: '#e3e7ee', tip: '#e5534b', band: '#2b2a3a', flame: { color: '#ffb347', glow: 3 } },
    },
  },
};
