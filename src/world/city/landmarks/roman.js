// Landmarks of ancient Rome (the city round the Colosseum in the year 80) as simple parts; see index.js for how a
// model works. Placement and main sizes live in CONFIG.arenas.colosseum.landmarks; the numbers here are only the
// proportions of the models (shares of those sizes, or metres for small details).

const TAU = Math.PI * 2;
const TEMPLE = { column: 0.42, entablature: 0.12, pediment: 0.24, porch: 0.38, steps: 3, front: 0.15, wall: 0.85 };
const ROUND_TEMPLE = { cella: 0.68, roof: 0.45, columns: 18 };
const BASILICA = { aisle: 0.62, nave: 0.5, roof: 0.22, storeys: 2, depth: 1.6, gallery: 1.2 };
const CIRCUS = { tiers: [[0.45, 0.55], [0.35, 0.8], [0.2, 1]], sand: 0.3, spina: [0.04, 0.7, 2.4], meta: [3, 7], gates: 12, end: 14 };
const THEATRE = { segments: 18, tiers: [[0.35, 0.45], [0.35, 0.75], [0.3, 1]], storeys: 3, arcade: 2.4, stage: [0.18, 0.75] };
const BATHS = { hall: [0.42, 0.62, 1], vaults: 3, dome: 0.22, wings: 0.18, court: 0.55 };
const ARCHWAY = { attic: 0.25, quadriga: [0.5, 0.18, 0.25] };
const META = { basin: [1, 0.08], drum: [0.45, 0.3], cone: [0.32, 1] };
const COLOSSUS = [                              // [x, y, z, width, height, depth] as shares of its height
  [0, 0.08, 0, 0.3, 0.16, 0.3],                 // pedestal (stone)
  [-0.05, 0.3, 0, 0.07, 0.28, 0.08], [0.05, 0.3, 0, 0.07, 0.28, 0.08], // legs
  [0, 0.56, 0, 0.18, 0.26, 0.1],                // body
  [-0.12, 0.6, 0, 0.05, 0.22, 0.06], [0.13, 0.78, 0, 0.05, 0.24, 0.06], // arms, the right one raised
  [0, 0.74, 0, 0.09, 0.09, 0.09],               // head
];
const RAYS = { count: 7, reach: 0.07, size: [0.012, 0.07] }; // the crown of rays over the Colossus' head
const PALACE = { podium: 0.35, court: 0.55, portico: 0.12, towers: 2 };
const MAUSOLEUM = { drum: 0.38, mound: 0.5, rings: 2, statue: [0.08, 0.16] };
const OBELISK = { foot: 0.11, top: 0.06, cap: 0.08, base: [0.2, 0.06] };
const PORTICO = { column: 0.9, roof: 0.35, spacing: 5 };
const BRIDGE = { deck: 1.4, parapet: [0.5, 1.1], arches: 5, pier: 1.2 };
const ISLAND = { deck: 2, prow: 0.18, wall: 0.6 };

/** A row of columns of `height` from (x0, z0) to (x1, z1), `count` of them, radius r, standing on y. */
function colonnade(add, color, [x0, z0], [x1, z1], count, r, y, height, solid = false) {
  for (let k = 0; k < count; k++) {
    const t = count > 1 ? k / (count - 1) : 0.5;
    add('cylinder', [x0 + (x1 - x0) * t, y, z0 + (z1 - z0) * t], [2 * r, height, 2 * r], color, { solid });
  }
}

/** Four wings round a courtyard: outer size [w, d], courtyard [cw, cd], with low hip roofs. */
function wings(add, C, [w, d], [cw, cd], y, h, color) {
  const wx = (w - cw) / 2;
  const wz = (d - cd) / 2;
  for (const side of [-1, 1]) {
    add('box', [0, y, side * (d / 2 - wz / 2)], [w, h, wz], color);
    add('pyramid', [0, y + h, side * (d / 2 - wz / 2)], [w, wz * 0.5, wz], C.roof[0]);
    add('box', [side * (w / 2 - wx / 2), y, 0], [wx, h, cd], color);
    add('pyramid', [side * (w / 2 - wx / 2), y + h, 0], [wx, wx * 0.5, cd], C.roof[1]);
  }
}

export const ROMAN = {
  /**
   * A temple on a high podium, front to -z: a porch of `columns` columns (peripteral: round all four sides too), the
   * cella behind, a gabled roof with a marble pediment and steps up to the porch. round: a round temple (Vesta).
   */
  temple(L, C, add) {
    if (L.round) return ROMAN.roundTemple(L, C, add);
    const [w, l] = L.size;
    const P = L.podium;
    const h = L.height;
    const r = (w / L.columns) * TEMPLE.column / 2;
    add('box', [0, 0, 0], [w, P, l], C.travertineShade);
    for (let k = 0; k < TEMPLE.steps; k++) {
      const depth = l * TEMPLE.front * (1 - k / TEMPLE.steps);
      add('box', [0, 0, -l / 2 - depth / 2], [w * 0.7, P * ((k + 1) / TEMPLE.steps), depth], C.travertine, { solid: k === 0 });
    }
    const porch = l * TEMPLE.porch;
    const front = -l / 2 + r * 1.5;
    add('box', [0, P, porch / 2], [w * TEMPLE.wall, h, l - porch - r * 2], C.marble);
    colonnade(add, C.marble, [-w / 2 + r * 1.2, front], [w / 2 - r * 1.2, front], L.columns, r, P, h);
    if (L.peripteral) {
      const along = Math.max(2, Math.round(((l - r * 3) / w) * L.columns));
      for (const side of [-1, 1]) colonnade(add, C.marble, [side * (w / 2 - r * 1.2), front], [side * (w / 2 - r * 1.2), l / 2 - r * 1.5], along, r, P, h);
    } else {
      colonnade(add, C.marble, [-w / 2 + r * 1.2, front + porch * 0.45], [w / 2 - r * 1.2, front + porch * 0.45], 2, r, P, h);
    }
    const top = P + h;
    const ent = h * TEMPLE.entablature;
    add('box', [0, top, 0], [w, ent, l], C.marble);
    add('prism', [0, top + ent, 0], [w, w * TEMPLE.pediment, l], C.roof[0]);
    add('prism', [0, top + ent, -l / 2 - 0.2], [w * 0.98, w * TEMPLE.pediment * 0.98, 0.4], C.marble, { solid: false });
    return [w, l * (1 + TEMPLE.front)];
  },

  /** A round temple: a drum of a cella in a ring of columns on a round podium, under a conical roof. */
  roundTemple(L, C, add) {
    const R = L.size[0] / 2;
    const P = L.podium;
    const h = L.height;
    add('cylinder', [0, 0, 0], [2 * R, P, 2 * R], C.travertineShade);
    add('cylinder', [0, P, 0], [2 * R * ROUND_TEMPLE.cella, h, 2 * R * ROUND_TEMPLE.cella], C.marble);
    const r = (TAU * R) / ROUND_TEMPLE.columns / 5;
    for (let k = 0; k < ROUND_TEMPLE.columns; k++) {
      const a = (k / ROUND_TEMPLE.columns) * TAU;
      add('cylinder', [Math.cos(a) * (R - r * 1.5), P, Math.sin(a) * (R - r * 1.5)], [2 * r, h, 2 * r], C.marble, { solid: false });
    }
    add('cylinder', [0, P + h, 0], [2 * R, h * TEMPLE.entablature, 2 * R], C.marble);
    add('cone', [0, P + h * (1 + TEMPLE.entablature), 0], [2 * R * 1.05, 2 * R * ROUND_TEMPLE.roof, 2 * R * 1.05], C.bronze);
    return [2 * R, 2 * R];
  },

  /** A basilica: a tall nave over lower aisles, its long sides opened by two storeys of arcades. */
  basilica(L, C, add) {
    const [w, l] = L.size;
    const h = L.height;
    const aisle = h * BASILICA.aisle;
    add('box', [0, 0, 0], [w, aisle, l], C.dark);
    add('box', [0, aisle, 0], [w * BASILICA.nave, h - aisle, l], C.travertine);
    add('prism', [0, h, 0], [w * BASILICA.nave * 1.06, w * BASILICA.nave * BASILICA.roof, l * 1.01], C.roof[0]);
    add('box', [0, aisle, 0], [w, BASILICA.gallery, l], C.travertineShade);
    const bays = Math.max(3, Math.round(l / (aisle / BASILICA.storeys)));
    const bay = l / bays;
    const storey = aisle / BASILICA.storeys;
    for (const side of [-1, 1]) {
      for (let s = 0; s < BASILICA.storeys; s++) {
        for (let k = 0; k < bays; k++) {
          add('arch', [side * (w / 2 + BASILICA.depth / 2), s * storey, -l / 2 + (k + 0.5) * bay], [bay, storey, BASILICA.depth], C.marble, { yaw: Math.PI / 2, solid: false });
        }
      }
    }
    return [w + 2 * BASILICA.depth, l];
  },

  /**
   * The Circus Maximus, along z: stands in three tiers on both long sides and round the curved end at +z, the
   * starting gates at -z, the sand track and the spina down the middle with an obelisk and the turning posts.
   */
  circus(L, C, add) {
    const [W, Lz] = L.size;
    const H = L.height;
    const straight = Lz - W;
    let out = W / 2;
    for (const [depth, rise] of CIRCUS.tiers) {
      const d = W * depth * 0.5;
      const h = H * rise;
      for (const side of [-1, 1]) add('box', [side * (out + d / 2), 0, -W / 4], [d, h, straight + W / 2], C.travertine);
      // The curved end: boxes round a half circle.
      const r = out + d / 2;
      const steps = CIRCUS.end;
      for (let k = 0; k < steps; k++) {
        const a = ((k + 0.5) / steps) * Math.PI;
        const seg = (Math.PI * r) / steps + 1;
        add('box', [Math.cos(a) * r, 0, straight / 2 + Math.sin(a) * r], [seg, h, d], C.travertine, { yaw: Math.PI / 2 - a });
      }
      out += d;
    }
    add('box', [0, 0, 0], [W * 0.92, CIRCUS.sand, Lz * 0.98 - W / 2], C.sand, { solid: false });
    const [sw, sl, sh] = CIRCUS.spina;
    add('box', [0, 0, 0], [W * sw, sh, Lz * sl], C.marble);
    const [mr, mh] = CIRCUS.meta;
    for (const side of [-1, 1]) for (let k = -1; k <= 1; k++) add('cone', [k * mr * 0.9, sh, side * (Lz * sl) / 2], [mr, mh, mr], C.bronze, { solid: false });
    ROMAN.obelisk({ height: L.obelisk }, C, (kind, [x, y, z], s, c, o) => add(kind, [x, y + sh, z], s, c, o));
    // The starting gates: a row of arches across the open end.
    const gate = W / CIRCUS.gates;
    for (let k = 0; k < CIRCUS.gates; k++) add('arch', [-W / 2 + (k + 0.5) * gate, 0, -straight / 2 - W / 4], [gate, H * 0.6, 3], C.travertineShade);
    return [W + 2 * (out - W / 2), Lz + W / 2];
  },

  /**
   * A theatre opening to -z: the half round of the stands in three tiers behind arcades, and the stage building
   * closing it.
   */
  theatre(L, C, add) {
    const R = L.radius;
    const H = L.height;
    let r0 = R * 0.25;
    for (const [depth, rise] of THEATRE.tiers) {
      const d = R * 0.75 * depth;
      for (let k = 0; k < THEATRE.segments; k++) {
        const a = ((k + 0.5) / THEATRE.segments) * Math.PI;
        const r = r0 + d / 2;
        add('box', [Math.cos(a) * r, 0, Math.sin(a) * r], [(Math.PI * (r + d / 2)) / THEATRE.segments + 0.5, H * rise, d], C.travertine, { yaw: Math.PI / 2 - a });
      }
      r0 += d;
    }
    const storey = H / THEATRE.storeys;
    const bays = THEATRE.segments * 2;
    for (let s = 0; s < THEATRE.storeys; s++) {
      for (let k = 0; k < bays; k++) {
        const a = ((k + 0.5) / bays) * Math.PI;
        const rr = R + THEATRE.arcade / 2;
        add('arch', [Math.cos(a) * rr, s * storey, Math.sin(a) * rr], [(Math.PI * rr) / bays + 0.3, storey, THEATRE.arcade], C.travertine, { yaw: Math.PI / 2 - a, solid: false });
      }
    }
    const [depth, height] = THEATRE.stage;
    add('box', [0, 0, -R * depth / 2], [2 * R, H * height, R * depth], C.travertineShade);
    add('pyramid', [0, H * height, -R * depth / 2], [2 * R, R * depth * 0.4, R * depth], C.roof[0]);
    return [2 * R + 2 * THEATRE.arcade, R * (1 + depth)];
  },

  /** Public baths: a vaulted central hall, a domed hot room, side wings and an exercise court. */
  baths(L, C, add) {
    const [w, d] = L.size;
    const h = L.height;
    const [hw, hd] = BATHS.hall;
    add('box', [0, 0, 0], [w * hw, h, d * hd], C.brick);
    for (let k = 0; k < BATHS.vaults; k++) {
      const z = -d * hd / 2 + ((k + 0.5) / BATHS.vaults) * d * hd;
      add('vault', [0, h, z], [w * hw, h * 0.3, (d * hd) / BATHS.vaults], C.brickDark, { yaw: Math.PI / 2 });
    }
    const R = w * BATHS.dome;
    add('cylinder', [0, 0, d * hd / 2 + R], [2 * R, h * 0.8, 2 * R], C.brick);
    add('dome', [0, h * 0.8, d * hd / 2 + R], [2 * R, R, 2 * R], C.lead);
    const ww = w * BATHS.wings;
    for (const side of [-1, 1]) {
      add('box', [side * (w * hw / 2 + ww / 2), 0, 0], [ww, h * 0.6, d * 0.8], C.brick);
      add('prism', [side * (w * hw / 2 + ww / 2), h * 0.6, 0], [ww, ww * 0.4, d * 0.8], C.roof[1]);
    }
    const court = d * BATHS.court;
    colonnade(add, C.travertine, [-w / 2, -d / 2 - court], [w / 2, -d / 2 - court], Math.round(w / PORTICO.spacing), PORTICO.column / 2, 0, h * 0.35);
    return [w, d + court];
  },

  /** A triumphal arch with its attic and a bronze four-horse chariot on top. */
  arch(L, C, add) {
    const [w, d] = L.size;
    const h = L.height;
    const body = h * (1 - ARCHWAY.attic);
    add('arch', [0, 0, 0], [w, body, d], C.marble);
    add('box', [0, body, 0], [w, h - body, d], C.marble);
    const [qw, qh, qd] = ARCHWAY.quadriga;
    add('box', [0, h, 0], [w * qw, h * qh, d * qd * 4], C.bronze, { solid: false });
    return [w, d];
  },

  /** The Meta Sudans: a tall cone of a fountain on a drum in a round basin. */
  fountain(L, C, add) {
    const h = L.height;
    const R = L.radius;
    add('cylinder', [0, 0, 0], [2 * R * META.basin[0], h * META.basin[1], 2 * R * META.basin[0]], C.travertine);
    add('cylinder', [0, 0, 0], [2 * R * META.drum[0], h * META.drum[1], 2 * R * META.drum[0]], C.brick);
    add('cone', [0, h * META.drum[1], 0], [2 * R * META.cone[0], h * (1 - META.drum[1]), 2 * R * META.cone[0]], C.brick);
    return [2 * R, 2 * R];
  },

  /** Nero's bronze Colossus on its pedestal, with its crown of rays. */
  colossus(L, C, add) {
    const h = L.height;
    COLOSSUS.forEach(([px, py, pz, w, hh, d], i) => add('box', [px * h, (py - hh / 2) * h, pz * h], [w * h, hh * h, d * h], i === 0 ? C.travertine : C.bronze));
    const head = COLOSSUS[COLOSSUS.length - 1];
    for (let k = 0; k < RAYS.count; k++) {
      const a = Math.PI * (k / (RAYS.count - 1) - 0.5);
      add('box', [Math.sin(a) * RAYS.reach * h, (head[1] + Math.cos(a) * RAYS.reach) * h, 0], [RAYS.size[0] * h, RAYS.size[1] * h, RAYS.size[0] * h], C.bronze, { solid: false, yaw: 0 });
    }
    return [COLOSSUS[0][3] * h, COLOSSUS[0][5] * h];
  },

  /** An imperial palace on the hill: a terrace of vaults, wings round a garden court lined with porticoes. */
  palace(L, C, add) {
    const [w, d] = L.size;
    const h = L.height;
    const podium = h * PALACE.podium;
    add('box', [0, 0, 0], [w, podium, d], C.brickDark);
    const court = [w * PALACE.court, d * PALACE.court];
    wings(add, C, [w, d], court, podium, h - podium, C.plaster[0]);
    const r = PORTICO.column / 2;
    for (const side of [-1, 1]) {
      colonnade(add, C.marble, [-court[0] / 2 + 1, side * (court[1] / 2 - 1)], [court[0] / 2 - 1, side * (court[1] / 2 - 1)], Math.round(court[0] / PORTICO.spacing), r, podium, (h - podium) * 0.6);
    }
    for (let k = 0; k < PALACE.towers; k++) {
      const x = (k ? 1 : -1) * w * 0.3;
      add('box', [x, h, -d / 2 + d * 0.1], [w * 0.12, h * 0.4, d * 0.12], C.plaster[1]);
      add('pyramid', [x, h * 1.4, -d / 2 + d * 0.1], [w * 0.13, w * 0.06, d * 0.13], C.roof[2]);
    }
    return [w, d];
  },

  /** The Mausoleum of Augustus: a round drum of travertine, an earth mound planted with cypresses, his statue on top. */
  mausoleum(L, C, add) {
    const R = L.radius;
    const h = L.height;
    add('cylinder', [0, 0, 0], [2 * R, h * MAUSOLEUM.drum, 2 * R], C.travertine);
    add('dome', [0, h * MAUSOLEUM.drum, 0], [2 * R * 0.95, h * MAUSOLEUM.mound, 2 * R * 0.95], C.lawn);
    for (let ring = 1; ring <= MAUSOLEUM.rings; ring++) {
      const rr = R * (1 - ring / (MAUSOLEUM.rings + 1)) * 0.9;
      const count = Math.round((TAU * rr) / 8);
      const y = h * MAUSOLEUM.drum + h * MAUSOLEUM.mound * (ring / (MAUSOLEUM.rings + 1));
      for (let k = 0; k < count; k++) {
        const a = (k / count) * TAU;
        add('cone', [Math.cos(a) * rr, y, Math.sin(a) * rr], [2, 9, 2], C.cypress[0], { solid: false });
      }
    }
    const [sw, sh] = MAUSOLEUM.statue;
    add('box', [0, h * (MAUSOLEUM.drum + MAUSOLEUM.mound) - 1, 0], [h * sw, h * sh, h * sw], C.bronze);
    return [2 * R, 2 * R];
  },

  /** The Pyramid of Cestius: a steep white pyramid. */
  pyramid(L, C, add) {
    add('pyramid', [0, 0, 0], [L.size, L.height, L.size], C.marble);
    return [L.size, L.size];
  },

  /** An Egyptian obelisk on its base. */
  obelisk(L, C, add) {
    const h = L.height;
    const [bw, bh] = OBELISK.base;
    add('box', [0, 0, 0], [h * bw, h * bh, h * bw], C.travertine);
    add('box', [0, h * bh, 0], [h * OBELISK.foot, h * (1 - bh - OBELISK.cap), h * OBELISK.foot], C.granite);
    add('pyramid', [0, h * (1 - OBELISK.cap), 0], [h * OBELISK.top * 1.4, h * OBELISK.cap, h * OBELISK.top * 1.4], C.gold, { solid: false });
    return [h * bw, h * bw];
  },

  /** A portico: a square of columns round a courtyard under a narrow roof (with a temple inside, `temple` true). */
  portico(L, C, add) {
    const [w, d] = L.size;
    const h = L.height;
    const r = PORTICO.column / 2;
    for (const side of [-1, 1]) {
      colonnade(add, C.marble, [-w / 2, side * d / 2], [w / 2, side * d / 2], Math.round(w / PORTICO.spacing) + 1, r, 0, h, true);
      colonnade(add, C.marble, [side * w / 2, -d / 2], [side * w / 2, d / 2], Math.round(d / PORTICO.spacing) + 1, r, 0, h, true);
      add('box', [0, h, side * d / 2], [w + 2 * r, h * PORTICO.roof * 0.4, 2 * r + 1], C.travertine, { solid: false });
      add('box', [side * w / 2, h, 0], [2 * r + 1, h * PORTICO.roof * 0.4, d], C.travertine, { solid: false });
    }
    if (L.temple) ROMAN.temple({ ...L.temple }, C, add);
    return [w, d];
  },

  /** A stone bridge of round arches over the river along z, with a deck and parapets (its ground is the water). */
  stoneBridge(L, C, add) {
    const { width, length, height } = L;
    const span = length / BRIDGE.arches;
    const bed = L.bed ?? 0;
    for (let k = 0; k < BRIDGE.arches; k++) {
      add('arch', [0, -bed, -length / 2 + (k + 0.5) * span], [span, height + bed, width], C.travertineShade, { yaw: Math.PI / 2 });
    }
    add('box', [0, height, 0], [width, BRIDGE.deck, length], C.travertine);
    const [pw, ph] = BRIDGE.parapet;
    for (const side of [-1, 1]) add('box', [side * (width / 2 - pw / 2), height + BRIDGE.deck, 0], [pw, ph, length], C.travertineShade, { solid: false });
    return [width, length];
  },

  /** The Tiber Island, built up like a ship: a travertine hull with a prow, its temple on the deck. */
  island(L, C, add) {
    const [w, l] = L.size;
    add('box', [0, -ISLAND.wall * 4, 0], [w, ISLAND.deck + ISLAND.wall * 4, l * (1 - ISLAND.prow)], C.travertine);
    for (const side of [-1, 1]) add('pyramid', [0, -ISLAND.wall * 4, side * l * (0.5 - ISLAND.prow / 2)], [w, ISLAND.deck + ISLAND.wall * 4, l * ISLAND.prow], C.travertine, { solid: false });
    add('box', [0, ISLAND.deck, 0], [w * 0.95, 0.2, l * (1 - ISLAND.prow) * 0.95], C.lawn, { solid: false });
    if (L.temple) ROMAN.temple(L.temple, C, (kind, [x, y, z], s, c, o) => add(kind, [x, y + ISLAND.deck, z], s, c, o));
    return [w, l];
  },
};
