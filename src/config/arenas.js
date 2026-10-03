// The arenas and their cities (free flight, landmarks, the city plan).
// A part of CONFIG (src/config.js); the same units and rules as there.
export default {
  // ── Arenas ─────────────────────────────────────────────────────────────────
  // An arena is everything around the pitch. Sizes are metres at pitch scale 1 (they grow with the pitch).
  // Add one: an entry here, a scenery module in src/world/arenas/ and a line in src/world/arenas/index.js.
  // sky (optional) recolours the sky and the fog, orbit is the camera flying around behind the menu.
  // match: the match its arena plays, the same for everybody (teams of `teams`, a size of pitch.sizes, a level of
  // ai.levels). An arena with a city (roam) keeps pitch.defaultSize: the city and its auctions are built at it.
  arenas: {
    meadow: {
      match: { teams: ['supernova', 'eclipse'], pitchSize: 'standard', difficulty: 'normal' },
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
      match: { teams: ['aurora', 'eclipse'], pitchSize: 'standard', difficulty: 'normal' },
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
      match: { teams: ['supernova', 'bocal'], pitchSize: 'standard', difficulty: 'normal' },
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
};
