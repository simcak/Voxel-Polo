// Convex polygons in a plane, as plain numbers (no rendering, so the LAN server has them too).
// A polygon is a list of corners [[u, v], …] going round counter-clockwise, with the origin inside it.

/** The outline of a goal shaped like <=>: pointed at both ends (u = ±width/2), flat top and bottom (v = ±span/2). */
export function goalOutline({ width, span, tip }) {
  const w = width / 2;
  const h = span / 2;
  const flat = w - tip;
  return [[w, 0], [flat, h], [-flat, h], [-w, 0], [-flat, -h], [flat, -h]];
}

/** The edges as outward unit normals `n` and their distance `d` from the origin (n · point = d on the edge). */
export function polygonEdges(points) {
  return points.map(([u0, v0], i) => {
    const [u1, v1] = points[(i + 1) % points.length];
    const len = Math.hypot(u1 - u0, v1 - v0);
    const n = [(v1 - v0) / len, -(u1 - u0) / len];
    return { n, d: n[0] * u0 + n[1] * v0 };
  });
}

/** The same polygon with every edge moved `d` outwards (negative: inwards), corners mitred. */
export function offsetPolygon(points, d) {
  const edges = polygonEdges(points);
  return points.map(([u, v], i) => {
    const a = edges[(i + points.length - 1) % points.length].n;
    const b = edges[i].n;
    const k = d / (1 + a[0] * b[0] + a[1] * b[1]);
    return [u + (a[0] + b[0]) * k, v + (a[1] + b[1]) * k];
  });
}

/**
 * How far out a point lies, as a share of the polygon: 0 in the middle, 1 on the edge, more outside. The rings of a
 * goal face are the polygon scaled by this share.
 */
export function gauge(edges, u, v) {
  let g = 0;
  for (const { n, d } of edges) g = Math.max(g, (n[0] * u + n[1] * v) / d);
  return g;
}

/** Signed distance from the edge lines: negative inside, the distance outside (exact inside, at least it outside). */
export function edgeDistance(edges, u, v) {
  let m = -Infinity;
  for (const { n, d } of edges) m = Math.max(m, n[0] * u + n[1] * v - d);
  return m;
}

/** The point of the outline nearest to (u, v), written to `out` as [u, v]; returns the distance. */
export function nearestOnOutline(points, u, v, out) {
  let best = Infinity;
  for (let i = 0; i < points.length; i++) {
    const [u0, v0] = points[i];
    const [u1, v1] = points[(i + 1) % points.length];
    const du = u1 - u0;
    const dv = v1 - v0;
    const t = Math.min(1, Math.max(0, ((u - u0) * du + (v - v0) * dv) / (du * du + dv * dv)));
    const pu = u0 + du * t;
    const pv = v0 + dv * t;
    const dist = Math.hypot(u - pu, v - pv);
    if (dist < best) {
      best = dist;
      out[0] = pu;
      out[1] = pv;
    }
  }
  return best;
}
