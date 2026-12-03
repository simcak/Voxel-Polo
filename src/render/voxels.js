import * as THREE from 'three';

// ─────────────────────────────────────────────────────────────────────────────
//  VOXELS · how every rider, scooter and ball is built
//
//  A model is a list of simple SHAPES in metres. They are painted, one after another, into a grid of small cubes
//  (`size` metres each). Then every cube face that is not hidden by a neighbour becomes two triangles of one mesh.
//  Each corner of a face gets darker the more cubes stand round it (ambient occlusion): that is what makes the
//  creases, eyes and panel lines read so well. Every cube gets a slightly different shade, so big areas are alive.
//
//  The shapes (all positions and sizes in metres, +x left, +y up, +z forward):
//    { box: [w, h, d], at: [x, y, z] }                    a box centred on `at`
//    { ball: [rx, ry, rz], at }                            an ellipsoid (a sphere when all three are equal)
//    { tube: r, length, axis: 'x' | 'y' | 'z', at }        a cylinder along an axis; `tip: r2` makes a cone
//                                                           (radius r at the − end, r2 at the + end)
//    { profile: [[z, y], …], width, at: [x] }              a side outline (forward z, up y) pushed `width` across x
//  Every shape has a `color`: a name of the palette the model is built with. And it may have:
//    mirror: true      a second copy on the other side (x → −x)
//    paint: true       only recolours cubes that are already there (stripes, numbers, panel lines, logos)
//    cut: true         removes cubes (holes, grooves, the inside of a nozzle)
//    part: 'name'      goes to its own little mesh that the code can move (a flap, a nozzle; see voxelParts)
//  A palette colour is a CSS colour, or { color, glow } for cubes that shine: they go to the `glow` mesh, which is
//  not lit by the sun and is bright enough to bloom (glow is the brightness, 1 = like a white wall).
// ─────────────────────────────────────────────────────────────────────────────

const AXES = { x: 0, y: 1, z: 2 };
const SHADE_SEED = 7919;
const color = new THREE.Color();

/** The box [min, max] (metres) a shape covers. */
function bounds(s) {
  const at = [s.at?.[0] ?? 0, s.at?.[1] ?? 0, s.at?.[2] ?? 0];
  let half;
  if (s.box) half = s.box.map((v) => v / 2);
  else if (s.ball) half = typeof s.ball === 'number' ? [s.ball, s.ball, s.ball] : s.ball;
  else if (s.tube !== undefined) {
    const r = Math.max(s.tube, s.tip ?? s.tube);
    half = [r, r, r];
    half[AXES[s.axis ?? 'y']] = s.length / 2;
  } else if (s.profile) {
    const zs = s.profile.map((p) => p[0]);
    const ys = s.profile.map((p) => p[1]);
    return [[at[0] - s.width / 2, Math.min(...ys), Math.min(...zs)], [at[0] + s.width / 2, Math.max(...ys), Math.max(...zs)]];
  } else throw new Error(`voxels: a shape needs box, ball, tube or profile: ${JSON.stringify(s)}`);
  return [at.map((v, i) => v - half[i]), at.map((v, i) => v + half[i])];
}

/** Point-in-polygon test of [z, y] in a profile (even-odd rule). */
function inProfile(points, z, y) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [zi, yi] = points[i];
    const [zj, yj] = points[j];
    if (yi > y !== yj > y && z < ((zj - zi) * (y - yi)) / (yj - yi) + zi) inside = !inside;
  }
  return inside;
}

/** Is the point (x, y, z) inside the shape? `size`: the cube size, so thin shapes never vanish. */
function inside(s, x, y, z, size) {
  const at = s.at ?? [];
  const dx = x - (at[0] ?? 0);
  const dy = y - (at[1] ?? 0);
  const dz = z - (at[2] ?? 0);
  const half = size / 2;
  if (s.box) return Math.abs(dx) <= Math.max(half, s.box[0] / 2) && Math.abs(dy) <= Math.max(half, s.box[1] / 2) && Math.abs(dz) <= Math.max(half, s.box[2] / 2);
  if (s.ball) {
    const [rx, ry, rz] = typeof s.ball === 'number' ? [s.ball, s.ball, s.ball] : s.ball;
    return (dx / rx) ** 2 + (dy / ry) ** 2 + (dz / rz) ** 2 <= 1;
  }
  if (s.tube !== undefined) {
    const d = [dx, dy, dz];
    const a = AXES[s.axis ?? 'y'];
    const along = d[a];
    if (Math.abs(along) > Math.max(half, s.length / 2)) return false;
    const k = s.length > 0 ? along / s.length + 0.5 : 0.5;
    const r = Math.max(half, s.tube + ((s.tip ?? s.tube) - s.tube) * k);
    return d[(a + 1) % 3] ** 2 + d[(a + 2) % 3] ** 2 <= r * r;
  }
  return Math.abs(dx) <= Math.max(half, s.width / 2) && inProfile(s.profile, z, y);
}

/** A shape and, for `mirror`, its copy on the other side. */
function expand(shapes) {
  const out = [];
  for (const s of shapes) {
    out.push(s);
    if (s.mirror) {
      if (s.profile) out.push({ ...s, mirror: false, at: [-(s.at?.[0] ?? 0)] });
      else out.push({ ...s, mirror: false, at: [-(s.at?.[0] ?? 0), s.at?.[1] ?? 0, s.at?.[2] ?? 0] });
    }
  }
  return out;
}

/**
 * The grid: every shape painted into cubes of `size` metres. The grid lines sit on whole multiples of `size`, so a
 * mirrored model is exactly symmetric. Returns { cells (palette index + 1 per cube, 0 = empty), n, origin }.
 */
function paintGrid(shapes, colorIndex, size) {
  const solid = shapes.filter((s) => !s.cut && !s.paint);
  if (!solid.length) return null;
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  for (const s of solid) {
    const [a, b] = bounds(s);
    for (let i = 0; i < 3; i++) {
      lo[i] = Math.min(lo[i], a[i]);
      hi[i] = Math.max(hi[i], b[i]);
    }
  }
  const origin = lo.map((v) => (Math.floor(v / size) - 1) * size);
  const n = hi.map((v, i) => Math.ceil((v - origin[i]) / size) + 1);
  const cells = new Uint8Array(n[0] * n[1] * n[2]);
  for (const s of shapes) {
    const [a, b] = bounds(s);
    const from = a.map((v, i) => Math.max(0, Math.floor((v - origin[i]) / size) - 1));
    const to = b.map((v, i) => Math.min(n[i] - 1, Math.ceil((v - origin[i]) / size) + 1));
    const value = s.cut ? 0 : colorIndex(s.color) + 1;
    for (let k = from[2]; k <= to[2]; k++) {
      const z = origin[2] + (k + 0.5) * size;
      for (let j = from[1]; j <= to[1]; j++) {
        const y = origin[1] + (j + 0.5) * size;
        for (let i = from[0]; i <= to[0]; i++) {
          const at = i + n[0] * (j + n[1] * k);
          if (s.paint && !cells[at]) continue;
          if (inside(s, origin[0] + (i + 0.5) * size, y, z, size)) cells[at] = value;
        }
      }
    }
  }
  return { cells, n, origin };
}

/** 0..1, the same for the same cube every time: the cube's own little shade. */
function hash(i, j, k) {
  const h = Math.sin(i * 12.9898 + j * 78.233 + k * 37.719 + SHADE_SEED) * 43758.5453;
  return h - Math.floor(h);
}

// The six faces of a cube: the axis d it faces along, its sign s, the two axes u, w across it, and its corners in
// (u, w) going round counter-clockwise as seen from outside.
const FACES = [0, 1, 2].flatMap((d) => [1, -1].map((s) => ({
  d, s, u: (d + 1) % 3, w: (d + 2) % 3,
  corners: s > 0 ? [[0, 0], [1, 0], [1, 1], [0, 1]] : [[0, 0], [0, 1], [1, 1], [1, 0]],
})));

/**
 * The visible faces of a grid as two geometries: lit cubes and glowing cubes. `colors`: [{ rgb, glow }] by palette
 * index. `look`: { ao: darkening per occluding neighbour (0..1), jitter: the cubes' own shade (0..1) }.
 */
function meshGrid({ cells, n, origin }, colors, size, look) {
  const out = { solid: { pos: [], nor: [], col: [], idx: [] }, glow: { pos: [], nor: [], col: [], idx: [] } };
  const [nx, ny, nz] = n;
  const filled = (c) => (c[0] < 0 || c[1] < 0 || c[2] < 0 || c[0] >= nx || c[1] >= ny || c[2] >= nz ? 0 : cells[c[0] + nx * (c[1] + ny * c[2])] ? 1 : 0);
  const cell = [0, 0, 0];
  const probe = [0, 0, 0];
  const corner = [0, 0, 0];
  const ao = [0, 0, 0, 0];
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const value = cells[i + nx * (j + ny * k)];
    if (!value) continue;
    const { rgb, glow } = colors[value - 1];
    const buf = glow ? out.glow : out.solid;
    const shade = 1 + (hash(i, j, k) - 0.5) * 2 * look.jitter;
    cell[0] = i; cell[1] = j; cell[2] = k;
    for (const { d, s, u, w, corners } of FACES) {
      probe[0] = i; probe[1] = j; probe[2] = k;
      probe[d] += s;
      if (filled(probe)) continue;
      const base = buf.pos.length / 3;
      for (let c = 0; c < 4; c++) {
        const [cu, cw] = corners[c];
        // Ambient occlusion: the cubes beside and across the corner, in the layer in front of the face.
        probe[u] = cell[u] + (cu ? 1 : -1); probe[w] = cell[w];
        const side1 = filled(probe);
        probe[u] = cell[u]; probe[w] = cell[w] + (cw ? 1 : -1);
        const side2 = filled(probe);
        probe[u] = cell[u] + (cu ? 1 : -1);
        const across = filled(probe);
        probe[u] = cell[u]; probe[w] = cell[w];
        ao[c] = side1 && side2 ? 3 : side1 + side2 + across;
        corner[d] = cell[d] + (s > 0 ? 1 : 0);
        corner[u] = cell[u] + cu;
        corner[w] = cell[w] + cw;
        buf.pos.push(origin[0] + corner[0] * size, origin[1] + corner[1] * size, origin[2] + corner[2] * size);
        buf.nor.push(d === 0 ? s : 0, d === 1 ? s : 0, d === 2 ? s : 0);
        const light = glow || shade * (1 - look.ao * ao[c]); // glowing cubes shine evenly
        buf.col.push(rgb.r * light, rgb.g * light, rgb.b * light);
      }
      // Split the quad along the diagonal that keeps the shading smooth.
      if (ao[0] + ao[2] > ao[1] + ao[3]) buf.idx.push(base + 1, base + 2, base + 3, base + 1, base + 3, base);
      else buf.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }
  const geometry = (b) => {
    if (!b.idx.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3));
    g.setIndex(b.idx);
    g.computeBoundingSphere();
    return g;
  };
  return { solid: geometry(out.solid), glow: geometry(out.glow) };
}

/**
 * Turns shapes into geometries: { solid, glow } (either may be null). `palette`: { name: colour | { color, glow } }.
 * `size`: metres per cube. `look`: { ao, jitter } (see meshGrid), and `far` ({ scale }, optional): the solid geometry
 * then gets a coarser twin in `userData.far`, the same shapes of cubes `far.scale` × as big, for when the model is so
 * far away that its cubes are smaller than a pixel (RiderView switches): it looks the same, at a quarter of the
 * triangles. The glowing cubes keep their size: bigger ones would shine over more of the picture.
 */
export function voxelize(shapes, palette, size, look) {
  const near = cubes(shapes, palette, size, look);
  const far = look.far && near.solid ? cubes(shapes, palette, size * look.far.scale, look).solid : null;
  if (far) near.solid.userData.far = far;
  return near;
}

/** The geometries { solid, glow } of shapes in cubes of `size` (see voxelize). */
function cubes(shapes, palette, size, look) {
  const names = [];
  const colorIndex = (name) => {
    if (!(name in palette)) throw new Error(`voxels: no colour "${name}" in the palette`);
    if (!names.includes(name)) names.push(name);
    return names.indexOf(name);
  };
  const grid = paintGrid(expand(shapes), colorIndex, size);
  if (!grid) return { solid: null, glow: null };
  const colors = names.map((name) => {
    const entry = palette[name];
    const css = typeof entry === 'object' ? entry.color : entry;
    return { rgb: color.set(css).clone(), glow: typeof entry === 'object' ? entry.glow : 0 };
  });
  return meshGrid(grid, colors, size, look);
}

/**
 * The geometries of a model with moving parts: shapes without `part` go to the base (''), the others to their part,
 * with the part's pivot (`pivots[part]`, metres: the point it turns round) as its origin. The shapes themselves are
 * all in model coordinates. Returns { '': { solid, glow }, part: { solid, glow }, … }: cache it, it is pure data.
 */
export function voxelParts(shapes, palette, size, look, pivots = {}) {
  const byPart = new Map();
  for (const s of shapes) {
    const key = s.part ?? '';
    if (!byPart.has(key)) byPart.set(key, []);
    byPart.get(key).push(s);
  }
  const out = {};
  for (const [key, list] of byPart) {
    const pivot = pivots[key] ?? [0, 0, 0];
    out[key] = voxelize(list, palette, size, look);
    for (const g of Object.values(out[key])) for (const twin of [g, g?.userData.far]) twin?.translate(-pivot[0], -pivot[1], -pivot[2]);
  }
  return out;
}

/**
 * Meshes for the geometries of voxelParts: { group, parts: { name: Group } }. Each part is a Group at its pivot, so
 * turning it turns the part round that point. `materials`: { solid, glow }. Lit meshes cast and take shadows.
 */
export function meshParts(geometries, materials, pivots = {}) {
  const group = new THREE.Group();
  const parts = {};
  for (const [key, { solid, glow }] of Object.entries(geometries)) {
    const holder = key ? new THREE.Group() : group;
    for (const [geometry, material] of [[solid, materials.solid], [glow, materials.glow]]) {
      if (!geometry) continue;
      const mesh = new THREE.Mesh(geometry, material);
      mesh.castShadow = mesh.receiveShadow = material === materials.solid;
      holder.add(mesh);
    }
    if (key) {
      holder.position.set(...(pivots[key] ?? [0, 0, 0]));
      group.add(holder);
      parts[key] = holder;
    }
  }
  return { group, parts };
}
