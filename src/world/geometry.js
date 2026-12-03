import * as THREE from 'three';
import { TAU } from '../core/math.js';

// Small geometry helpers shared by the scenery of every arena.

const dummy = new THREE.Object3D();
const ARCH_SEGMENTS = 8;        // corners of the round head of an arch
const color = new THREE.Color();

/**
 * Builds one InstancedMesh from a list of transforms { p, yaw?, rx?, rz?, s, c }:
 * position, rotation (yaw, then tilt rx and roll rz), scale (number or [x, y, z]) and colour.
 */
export function instanced(geometry, material, items) {
  const mesh = new THREE.InstancedMesh(geometry, material, Math.max(1, items.length));
  mesh.count = items.length;
  items.forEach((it, i) => {
    dummy.position.copy(it.p);
    dummy.rotation.set(it.rx ?? 0, it.yaw ?? 0, it.rz ?? 0, 'YXZ');
    if (typeof it.s === 'number') dummy.scale.setScalar(it.s);
    else dummy.scale.set(...(it.s ?? [1, 1, 1]));
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    mesh.setColorAt(i, color.set(it.c ?? '#ffffff'));
  });
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  return mesh;
}

/**
 * A flat square grid (y = 0) of `size` metres round (0, 0), faces up, indexed: its rows and columns `step` metres apart
 * within `near` metres of the middle, and every one further out `grow` × as far from the one before, to the edge.
 * Fine round the middle, coarse far out, and still lined up with x and z like a plain grid.
 */
export function gradedGrid(size, step, near, grow) {
  const half = size / 2;
  const lines = [0];
  let gap = step;
  for (let at = step; at < half - gap / 2; at += gap) {
    lines.push(at);
    if (at >= near) gap *= grow;
  }
  lines.push(half);
  const axis = [...lines.slice(1).reverse().map((v) => -v), ...lines];
  const n = axis.length;
  const pos = [];
  for (const z of axis) for (const x of axis) pos.push(x, 0, z);
  const index = [];
  for (let j = 0; j < n - 1; j++) {
    for (let i = 0; i < n - 1; i++) {
      const a = j * n + i;
      index.push(a, a + n, a + 1, a + n, a + n + 1, a + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  return g;
}

/** Flat ring of constant width that follows an ellipse (pitch markings). */
export function ellipseRing(a, b, width, segments = 96) {
  const pts = [];
  const at = (t, off) => {
    const c = Math.cos(t);
    const s = Math.sin(t);
    const nl = Math.hypot(c / a, s / b);
    return [a * c + (c / a / nl) * off, b * s + (s / b / nl) * off];
  };
  for (let i = 0; i < segments; i++) {
    const t0 = (i / segments) * TAU;
    const t1 = ((i + 1) / segments) * TAU;
    const [ax, az] = at(t0, -width / 2);
    const [bx, bz] = at(t0, width / 2);
    const [cx, cz] = at(t1, -width / 2);
    const [dx, dz] = at(t1, width / 2);
    pts.push(ax, 0, az, dx, 0, dz, bx, 0, bz, ax, 0, az, cx, 0, cz, dx, 0, dz);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  g.computeVertexNormals();
  return g;
}

/** Point of an ellipse (half-axes a along x, b along z) at parameter t, on the ground. */
export function ellipsePoint(a, b, t, out = new THREE.Vector3()) {
  return out.set(Math.cos(t) * a, 0, Math.sin(t) * b);
}

/** Yaw that faces the centre of an ellipse from its point at parameter t (models face +Z). */
export function inwardYaw(a, b, t) {
  return Math.atan2(-Math.cos(t) / a, -Math.sin(t) / b);
}

/**
 * Parameters t of `count` points spread evenly by arc length along an ellipse, from t0 to t1
 * (the whole ellipse by default, then the last point does not repeat the first).
 */
export function ellipseStations(a, b, count, t0 = 0, t1 = TAU) {
  const closed = Math.abs(t1 - t0 - TAU) < 1e-9;
  const steps = Math.max(64, count * 8);
  const lengths = [0];
  let prev = ellipsePoint(a, b, t0);
  const p = new THREE.Vector3();
  for (let i = 1; i <= steps; i++) {
    ellipsePoint(a, b, t0 + ((t1 - t0) * i) / steps, p);
    lengths.push(lengths[i - 1] + p.distanceTo(prev));
    prev = prev.copy(p);
  }
  const total = lengths[steps];
  const out = [];
  const pieces = closed ? count : Math.max(1, count - 1);
  for (let k = 0, i = 0; k < count; k++) {
    const target = count === 1 ? total / 2 : (total * k) / pieces;
    while (i < steps && lengths[i + 1] < target) i++;
    const f = (target - lengths[i]) / Math.max(1e-9, lengths[i + 1] - lengths[i]);
    out.push(t0 + ((t1 - t0) * (i + Math.min(1, f))) / steps);
  }
  return out;
}

/** The parameter reached by walking `distance` metres along an ellipse from parameter t (negative = backwards). */
export function ellipseWalk(a, b, t, distance, step = 0.002) {
  const dir = Math.sign(distance);
  let left = Math.abs(distance);
  while (left > 0) {
    const speed = Math.hypot(a * Math.sin(t), b * Math.cos(t)); // metres per unit of t
    const dt = Math.min(step, left / speed);
    t += dir * dt;
    left -= dt * speed;
  }
  return t;
}

/**
 * A band that follows an ellipse (a ring of quads) from `inner` to `outer`, each { a, b, y }.
 * Used for the tiers, walls and roofs of round stands. Returns a non-indexed BufferGeometry.
 */
export function ellipseBand(inner, outer, segments = 128, t0 = 0, t1 = TAU) {
  const pts = [];
  const p = (e, t) => [Math.cos(t) * e.a, e.y, Math.sin(t) * e.b];
  for (let i = 0; i < segments; i++) {
    const ta = t0 + ((t1 - t0) * i) / segments;
    const tb = t0 + ((t1 - t0) * (i + 1)) / segments;
    const [a, b, c, d] = [p(inner, ta), p(outer, ta), p(inner, tb), p(outer, tb)];
    pts.push(...a, ...c, ...b, ...b, ...c, ...d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  g.computeVertexNormals();
  return g;
}

/** Merges non-indexed geometries that share the same attributes (position, and color when all have it). */
export function mergeGeometries(list) {
  const parts = list.map((g) => (g.index ? g.toNonIndexed() : g));
  const withColor = parts.every((g) => g.attributes.color);
  const total = parts.reduce((n, g) => n + g.attributes.position.array.length, 0);
  const positions = new Float32Array(total);
  const colors = withColor ? new Float32Array(total) : null;
  let offset = 0;
  for (const g of parts) {
    positions.set(g.attributes.position.array, offset);
    if (colors) colors.set(g.attributes.color.array, offset);
    offset += g.attributes.position.array.length;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  if (colors) out.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  out.computeVertexNormals();
  return out;
}

/** Paints a whole non-indexed geometry in one colour (vertex colours, for merging). */
export function paint(geometry, hex) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  color.set(hex);
  const n = g.attributes.position.count;
  const cols = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) cols.set([color.r, color.g, color.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  return g;
}

/**
 * Fans of round stands in `W.wedges` crowd sections (W: { wedges, fill, seats }), left to right as seen from the
 * pitch, each filling `fill` of its share of the ellipse `base`. seatRows: [{ e: { a, b }, y }], one per row of fans;
 * cards are cardHeight high and as wide as the gap between two fans of the front row (wider further up).
 */
export function ellipseCrowd(pitch, base, seatRows, W, cardHeight) {
  const edges = ellipseStations(base.a, base.b, W.wedges);
  const sections = [];
  for (let w = 0; w < W.wedges; w++) {
    const t0 = edges[w];
    const t1 = w + 1 < W.wedges ? edges[w + 1] : edges[0] + TAU;
    const span = (t1 - t0) * W.fill;
    const start = t0 + (t1 - t0 - span) / 2;
    const middle = start + span / 2;
    const team = pitch.teams.find((id) => pitch.defendSide(id) === Math.sign(Math.cos(middle))) ?? pitch.teams[w % 2];
    const rows = seatRows.map(({ e, y }) => Array.from({ length: W.seats }, (_, c) => {
      const t = start + ((c + 0.5) / W.seats) * span;
      return { pos: ellipsePoint(e.a, e.b, t).setY(y), yaw: inwardYaw(e.a, e.b, t) };
    }));
    const spacing = (row) => row[0].pos.distanceTo(row[1].pos);
    const front = spacing(rows[0]);
    for (const row of rows) {
      const k = spacing(row) / front; // rows further up are longer: their cards stretch to close the gaps
      for (const seat of row) seat.width = k;
    }
    sections.push({ team, rows, card: [front, cardHeight] });
  }
  return sections;
}

/** One bay of an arcade facing +Z: a wall panel `width` × `height`, `depth` thick, with a round-headed arch. */
export function archPanel(width, height, open, sill, top, depth) {
  const r = open / 2;
  const spring = top - r;
  const shape = new THREE.Shape()
    .moveTo(-width / 2, 0)
    .lineTo(width / 2, 0)
    .lineTo(width / 2, height)
    .lineTo(-width / 2, height)
    .lineTo(-width / 2, 0);
  shape.holes.push(new THREE.Path().moveTo(-r, sill).lineTo(r, sill).lineTo(r, spring).absarc(0, spring, r, 0, Math.PI, false).lineTo(-r, sill));
  return new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: ARCH_SEGMENTS }).translate(0, 0, -depth / 2);
}
