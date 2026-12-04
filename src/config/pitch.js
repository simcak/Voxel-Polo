// The pitch: size, goals, zones, water, lines and benches.
// A part of CONFIG (src/config.js); the same units and rules as there.
export default {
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
    // pulse share and speed), how fast a red flash fades (a shot from the crease bouncing off), its lights.
    goalLook: {
      facePixels: 3, faceOpacity: 0.82,
      band: { gap: 0.12, tube: 0.16 },
      glow: { count: 3, height: 3.2, radius: 1.6, pad: 0.45, opacity: 0.45, pulse: 0.2, speed: 3.2 },
      flashFade: 1.5,
      // A neon line round the opening in the light team colour (`width` m, standing `proud` m out of the frame), and
      // chase lights round the frame: cubes of `size` m every `spacing` m, `waves` waves of light running round at
      // `speed` rad/s (`sharp`: how short a wave is), `dim` between them; after a goal all blaze for `cheer` s.
      neon: { width: 0.2, proud: 0.04, glow: 1.35 },
      leds: { size: 0.3, spacing: 1.4, glow: 1.9, dim: 0.18, waves: 3, speed: 6, sharp: 4, cheer: 2.5 },
      blockedTint: 0.85,        // how much the rival goal gets `blocked` while you carry the Comet where a shot would not count
      // The frame is in the colour of the team that defends the goal (its band, pads and glows in its light colour):
      // nobody has to ask which goal is whose. While a shot would not count it turns `blocked` (its lights red).
      blocked: '#8a8796',
      // On each top corner a flag of the team with its crest: a pole `pole` m tall (`poleRadius`), the cloth `size` m
      // (`pixels` per metre), waving `wave` m at `speed` rad/s in `ripples` waves along it.
      flags: { pole: 4.5, poleRadius: 0.12, size: [4.2, 2.8], pixels: 8, wave: 0.35, speed: 5, ripples: 1.6 },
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
    // Textures: metres per tile of the mown grass (one light and one dark stripe).
    texture: { grass: 18.5 },
    // The grass tile: `pixels` square, blades per pixel, clover leaves and daisies per pixel; anisotropy keeps it
    // sharp far away.
    grass: { pixels: 96, blades: 0.1, clover: 0.004, daisies: 0.0008, anisotropy: 8 },
    // The crease water (render/water.js): waves in pixels of `pixel` m (`scale`: waves per metre, `speed`), from `deep`
    // to palette.shallows and its crests palette.shallowsLight, glints of the sun `glint` × as bright as white.
    water: { pixel: 0.35, scale: 0.11, speed: 0.8, deep: '#6cc2da', glint: 2.2, opacity: 0.9 },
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
};
