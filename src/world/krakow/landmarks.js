// The landmarks of Renaissance Kraków as simple parts. Every model is drawn in its own frame: +z runs along the
// building (for a church from the front to the apse), +x across it, y up from the ground; the city plan turns and
// moves it into place. Placement and main sizes live in CONFIG.arenas.krakow.landmarks; the numbers here are only
// the proportions of the models (shares of those sizes, or metres for small details).
//
// A model calls add(kind, [x, y, z], [width, height, depth], colour, { yaw, solid }) for each part, where y is the
// bottom of the part and kind is one of box · cylinder · octagon · cone · spire · pyramid · prism (a gable roof,
// ridge along z) · dome. It returns its footprint on the ground: [width, depth].

const NAVE_ROOF = 0.6;                 // church roof height as a share of the nave width
const CHANCEL = [0.3, 0.65, 0.9];      // default chancel: share of the length, width and height of the nave
const BUTTRESS = { every: 8, size: [1.2, 0.8, 1.6] };  // metres apart; [depth out, share of the height, width]
const WINDOW = { size: [0.3, 0.5, 2.2], sill: 0.25 };  // [depth, share of the height, width], sill as share of the height
const TOWER = {
  gothic: { body: 0.6, drum: 0.07, spire: 0.33, pinnacles: 0.35, ball: 0.06 },
  dome: { body: 0.72, dome: 0.12, lantern: 0.08, spire: 0.08 },
  helm: { body: 0.68, dome: 0.1, lantern: 0.1, spire: 0.12 },
  pyramid: { body: 0.78, roof: 0.22 },
  spire: { body: 0.6, spire: 0.4 },
};
const TURRET = { size: 2.4, height: 8, spire: 7 };
const FRONT = { window: [0.3, 0.42, 0.28], sill: 0.3, portal: [4, 6] }; // west window: [share of the width, of the height, sill]; portal (m)
const TOWER_WINDOW = { size: [1.2, 5], from: 0.55 };                // slits high on every face of a tower (m), from this share of its body up    // ridge turret over the middle of a church roof (m)
const DOME = { drum: 0.8, cap: 1.4, lantern: [0.25, 0.7], chapel: 0.55 }; // shares of the dome radius (chapel: of the nave height)
const SCAFFOLD = { poles: 8, height: 2.4, pole: 0.35, cap: 0.5 };
const ATTIC = { pinnacle: [0.9, 1.6], every: 4, roof: 0.8 };
const HALL_ROOF = 0.35;                // share of the width
const PASSAGE = [0.2, 0.45, 6];        // the dark passage through the middle of the cloth hall: [depth, share of the height, width]
const TOWN_HALL = { body: 0.72, gallery: 1.2, drum: 0.06, dome: 0.08, spire: 0.14 };
const GATE = { body: 0.72, passage: [5, 7] };
const BARBICAN = { turret: 2.2, turretHeight: 1.45, neck: [8, 0.6], slits: 12, merlons: 30, merlon: [1.6, 1.4, 1] };
const CASTLE = { roof: 0.35, arcade: 0.08, towerSize: 11 };
const DEN = { rocks: 7, opening: [4, 3] };
const BRIDGE = { rail: [0.25, 1.1] };

/** Builds one landmark with `add` (see above) from its config `L` and the city colours `C`; returns its footprint. */
export function buildLandmark(L, C, add) {
  return MODELS[L.kind](L, C, add);
}

const roofColor = (C) => C.roof[0];

const MODELS = {
  /** A church: nave, chancel with a polygonal apse, buttresses and windows, towers, a ridge turret and domes. */
  church(L, C, add) {
    const { length, width, height } = L;
    const [cl, cw, ch] = L.chancel ?? [length * CHANCEL[0], width * CHANCEL[1], height * CHANCEL[2]];
    const nave = length - cl;
    const front = -length / 2;
    add('box', [0, 0, front + nave / 2], [width, height, nave], C.brick);
    add('prism', [0, height, front + nave / 2], [width, width * NAVE_ROOF, nave], roofColor(C));
    const cz = front + nave + cl / 2;
    add('box', [0, 0, cz - cw / 4], [cw, ch, cl - cw / 2], C.brick);
    add('prism', [0, ch, cz - cw / 4], [cw, cw * NAVE_ROOF, cl - cw / 2], roofColor(C));
    add('octagon', [0, 0, length / 2 - cw / 2], [cw, ch, cw], C.brick);
    add('cone', [0, ch, length / 2 - cw / 2], [cw, cw * NAVE_ROOF, cw], roofColor(C));
    for (let z = front + BUTTRESS.every; z < length / 2 - cw; z += BUTTRESS.every) {
      const inChancel = z > front + nave;
      const w = inChancel ? cw : width;
      const h = inChancel ? ch : height;
      for (const side of [-1, 1]) {
        add('box', [side * (w / 2 + BUTTRESS.size[0] / 2), 0, z], [BUTTRESS.size[0], h * BUTTRESS.size[1], BUTTRESS.size[2]], C.brickDark, { solid: false });
        add('box', [side * (w / 2 + WINDOW.size[0] / 2), h * WINDOW.sill, z + BUTTRESS.every / 2], [WINDOW.size[0], h * WINDOW.size[1], WINDOW.size[2]], C.dark, { solid: false });
      }
    }
    add('box', [0, height * FRONT.sill, front - 0.15], [width * FRONT.window[0], height * FRONT.window[1], 0.3], C.dark, { solid: false });
    add('box', [0, 0, front - 0.15], [FRONT.portal[0], FRONT.portal[1], 0.3], C.dark, { solid: false });
    for (const t of L.towers ?? []) {
      const z = front + (t.at ?? 0) * length + t.size / 2;
      const x = t.side * (width / 2 - t.size / 2);
      tower(add, C, [x, z], t.size, t.height, t.top);
    }
    if (L.turret) {
      add('octagon', [0, height + width * NAVE_ROOF * 0.5, front + nave / 2], [TURRET.size, TURRET.height, TURRET.size], C.lead, { solid: false });
      add('spire', [0, height + width * NAVE_ROOF * 0.5 + TURRET.height, front + nave / 2], [TURRET.size * 1.1, TURRET.spire, TURRET.size * 1.1], C.lead, { solid: false });
    }
    for (const [x, z, r, gold] of L.domes ?? []) {
      const chapel = Math.abs(x) > width / 2;
      const base = chapel ? height * DOME.chapel : height;
      if (chapel) add('box', [x, 0, z], [2 * r + 2, base, 2 * r + 2], C.stone);
      dome(add, C, [x, base, z], r, gold ? C.gold : C.copper, L.scaffold);
    }
    return [width + 2 * BUTTRESS.size[0], length];
  },

  /** A long hall with a Renaissance attic (the Cloth Hall, the Old Synagogue). */
  hall(L, C, add) {
    const [w, d] = L.size;
    const h = L.height;
    add('box', [0, 0, 0], [w, h, d], C.stone);
    add('prism', [0, h, 0], [w * ATTIC.roof, w * HALL_ROOF, d * 0.96], roofColor(C));
    add('box', [0, h, 0], [w + 0.4, L.attic, d + 0.4], C.attic);
    for (const side of [-1, 1]) {
      add('box', [side * (w / 2 + PASSAGE[0] / 2), 0, 0], [PASSAGE[0], h * PASSAGE[1], PASSAGE[2]], C.dark, { solid: false });
      for (let z = -d / 2 + ATTIC.every / 2; z < d / 2; z += ATTIC.every) {
        add('pyramid', [side * (w / 2), h + L.attic, z], [ATTIC.pinnacle[0], ATTIC.pinnacle[1], ATTIC.pinnacle[0]], C.attic, { solid: false });
      }
    }
    return [w, d];
  },

  /** The town hall: a hall and its tall tower with a gallery and a helm. */
  townHall(L, C, add) {
    const [s, h] = L.tower;
    const [hw, hh, hd] = L.hall;
    const body = h * TOWN_HALL.body;
    add('box', [0, 0, 0], [s, body, s], C.brick);
    add('box', [0, body, 0], [s + TOWN_HALL.gallery, TOWN_HALL.gallery, s + TOWN_HALL.gallery], C.stone);
    const drum = h * TOWN_HALL.drum;
    add('octagon', [0, body + TOWN_HALL.gallery, 0], [s * 0.7, drum, s * 0.7], C.stone);
    let y = body + TOWN_HALL.gallery + drum;
    add('dome', [0, y, 0], [s * 0.75, h * TOWN_HALL.dome, s * 0.75], C.copper);
    y += h * TOWN_HALL.dome;
    add('spire', [0, y, 0], [s * 0.3, h - y, s * 0.3], C.copper, { solid: false });
    const z = -(hd / 2 + s / 2);
    add('box', [0, 0, z], [hw, hh, hd], C.stone);
    add('prism', [0, hh, z], [hw, hw * HALL_ROOF, hd], roofColor(C));
    return [hw, hd + s];
  },

  /** A college round a courtyard (Collegium Maius). */
  court(L, C, add) {
    wings(add, C, L.size, L.court, L.height, C.brick, CASTLE.roof);
    return L.size;
  },

  /** A gate tower on the town wall, with its passage. */
  gate(L, C, add) {
    tower(add, C, [0, 0], L.size, L.height, 'helm');
    for (const side of [-1, 1]) add('box', [0, 0, side * (L.size / 2 + 0.05)], [GATE.passage[0], GATE.passage[1], 0.2], C.dark, { solid: false });
    return [L.size, L.size];
  },

  /** The round Barbican with its seven turrets and the neck to the gate. */
  barbican(L, C, add) {
    const R = L.radius;
    add('cylinder', [0, 0, 0], [2 * R, L.height, 2 * R], C.brick);
    for (let k = 0; k < L.turrets; k++) {
      const a = (k / L.turrets) * Math.PI * 2;
      const [x, z] = [Math.cos(a) * R, Math.sin(a) * R];
      const th = L.height * BARBICAN.turretHeight;
      add('cylinder', [x, 0, z], [2 * BARBICAN.turret, th, 2 * BARBICAN.turret], C.brick);
      add('spire', [x, th, z], [2.4 * BARBICAN.turret, BARBICAN.turret * 3, 2.4 * BARBICAN.turret], C.copper, { solid: false });
    }
    for (let k = 0; k < BARBICAN.slits; k++) {
      const a = ((k + 0.5) / BARBICAN.slits) * Math.PI * 2;
      add('box', [Math.cos(a) * (R + 0.1), L.height * 0.5, Math.sin(a) * (R + 0.1)], [0.3, 1.4, 0.3], C.dark, { yaw: -a, solid: false });
    }
    const [mw, mh, md] = BARBICAN.merlon;
    for (let k = 0; k < BARBICAN.merlons; k++) {
      const a = (k / BARBICAN.merlons) * Math.PI * 2;
      add('box', [Math.cos(a) * (R - md / 2), L.height, Math.sin(a) * (R - md / 2)], [mw, mh, md], C.brick, { yaw: Math.PI / 2 - a, solid: false });
    }
    const [nw, nh] = BARBICAN.neck;
    add('box', [0, 0, R + L.neck / 2], [nw, L.height * nh, L.neck], C.brick);
    return [2 * R, 2 * R + L.neck];
  },

  /** Wawel Castle: four wings round the arcaded courtyard, with corner towers. */
  castle(L, C, add) {
    const [w, d] = L.size;
    wings(add, C, L.size, L.court, L.height, C.stone, CASTLE.roof);
    const [cw, cd] = L.court;
    for (const side of [-1, 1]) {
      // The arcaded galleries round the courtyard: three dark bands on each inner wall.
      for (let k = 0; k < 3; k++) {
        const y = L.height * (0.08 + k * 0.3);
        const h = L.height * 0.2;
        add('box', [side * (cw / 2 - 0.1), y, 0], [0.2, h, cd], C.dark, { solid: false });
        add('box', [0, y, side * (cd / 2 - 0.1)], [cw, h, 0.2], C.dark, { solid: false });
      }
    }
    const s = CASTLE.towerSize;
    for (const [x, z, top] of [[w / 2, -d / 2, 'helm'], [-w / 2, -d / 2, 'pyramid'], [w / 2, d / 2, 'dome']]) tower(add, C, [x, z], s, L.towers, top);
    return [w + s, d + s];
  },

  /** The Dragon's Den: a heap of rocks with a dark cave mouth at the foot of the hill. */
  den(L, C, add) {
    for (let k = 0; k < DEN.rocks; k++) {
      const a = (k / DEN.rocks) * Math.PI * 2;
      const r = L.size * (0.3 + 0.2 * Math.sin(a * 3));
      add('box', [Math.cos(a) * r, 0, Math.sin(a) * r], [L.size * 0.5, L.size * (0.35 + 0.25 * Math.cos(a * 2)), L.size * 0.45], C.stoneDark, { yaw: a });
    }
    add('box', [0, 0, -L.size * 0.55], [DEN.opening[0], DEN.opening[1], 0.3], C.dark, { solid: false });
    return [L.size, L.size];
  },

  /** Only a name on the map (the shape is in the ground). */
  marker() {
    return [0, 0];
  },

  /** A wooden bridge on piers (its ground is the water). */
  bridge(L, C, add, B = L.bridge) {
    add('box', [0, B.height, 0], [B.width, 0.8, L.length], C.wood);
    for (const side of [-1, 1]) add('box', [side * (B.width / 2 - BRIDGE.rail[0] / 2), B.height + 0.8, 0], [BRIDGE.rail[0], BRIDGE.rail[1], L.length], C.timber, { solid: false });
    for (let k = 0; k < B.piers; k++) {
      const z = ((k + 1) / (B.piers + 1) - 0.5) * L.length;
      add('box', [0, -6, z], [B.width + 1, B.height + 6, B.pier], C.timber);
    }
    return [B.width, L.length];
  },
};

/** A tower of `size` and `height` at [x, z], its top in one of the TOWER styles. */
export function tower(add, C, [x, z], size, height, top = 'pyramid') {
  const T = TOWER[top];
  const body = height * T.body;
  add('box', [x, 0, z], [size, body, size], C.brick);
  const [ww, wh] = TOWER_WINDOW.size;
  for (const [dx, dz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
    add('box', [x + (dx * (size + 0.3)) / 2, body * TOWER_WINDOW.from, z + (dz * (size + 0.3)) / 2], [dx ? 0.3 : ww, wh, dz ? 0.3 : ww], C.dark, { solid: false });
  }
  if (top === 'pyramid') {
    add('pyramid', [x, body, z], [size * 1.1, height * T.roof, size * 1.1], roofColor(C));
    return;
  }
  if (top === 'spire') {
    add('spire', [x, body, z], [size * 0.95, height * T.spire, size * 0.95], C.copper);
    return;
  }
  if (top === 'gothic') {
    // St Mary's helm: an octagonal drum, a tall spire ringed by small pinnacles, a golden crown near the top.
    const drum = height * T.drum;
    add('octagon', [x, body, z], [size * 0.85, drum, size * 0.85], C.brick);
    const y = body + drum;
    const spire = height * T.spire;
    add('spire', [x, y, z], [size * 0.8, spire, size * 0.8], C.copper);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      const r = size * 0.48;
      add('spire', [x + Math.cos(a) * r, y - drum * 0.4, z + Math.sin(a) * r], [1.1, spire * T.pinnacles, 1.1], C.copper, { solid: false });
    }
    add('dome', [x, y + spire * 0.72, z], [size * 0.3, height * T.ball, size * 0.3], C.gold, { solid: false });
    return;
  }
  // dome / helm: a Renaissance cupola, a lantern and a small spire.
  add('dome', [x, body, z], [size * 0.95, height * T.dome, size * 0.95], C.copper);
  const y = body + height * T.dome;
  add('octagon', [x, y, z], [size * 0.3, height * T.lantern, size * 0.3], C.copper, { solid: false });
  add('spire', [x, y + height * T.lantern, z], [size * 0.32, height * T.spire, size * 0.32], C.copper, { solid: false });
}

/** A dome of radius r on a drum at `base` (y the top of the roof); under scaffolding while it is being built. */
function dome(add, C, [x, y, z], r, color, scaffold) {
  const drum = r * DOME.drum;
  add('cylinder', [x, y, z], [2 * r, drum, 2 * r], C.stone);
  if (scaffold) {
    add('dome', [x, y + drum, z], [2 * r, r * DOME.cap * SCAFFOLD.cap, 2 * r], C.scaffold, { solid: false });
    for (let k = 0; k < SCAFFOLD.poles; k++) {
      const a = (k / SCAFFOLD.poles) * Math.PI * 2;
      add('box', [x + Math.cos(a) * (r + 1), y, z + Math.sin(a) * (r + 1)], [SCAFFOLD.pole, drum + r * SCAFFOLD.height, SCAFFOLD.pole], C.scaffold, { solid: false });
    }
    return;
  }
  add('dome', [x, y + drum, z], [2 * r, r * DOME.cap, 2 * r], color);
  const [lw, lh] = DOME.lantern;
  add('octagon', [x, y + drum + r * DOME.cap, z], [r * lw * 2, r * lh, r * lw * 2], color, { solid: false });
}

/** Four wings round a courtyard: outer size [w, d], courtyard [cw, cd], with gable roofs. */
function wings(add, C, [w, d], [cw, cd], h, color, roof) {
  const wx = (w - cw) / 2;
  const wz = (d - cd) / 2;
  for (const side of [-1, 1]) {
    add('box', [0, 0, side * (d / 2 - wz / 2)], [w, h, wz], color);
    add('prism', [0, h, side * (d / 2 - wz / 2)], [wz, wz * roof * 2, w], roofColor(C), { yaw: Math.PI / 2 });
    add('box', [side * (w / 2 - wx / 2), 0, 0], [wx, h, cd], color);
    add('prism', [side * (w / 2 - wx / 2), h, 0], [wx, wx * roof * 2, cd], roofColor(C));
  }
}
