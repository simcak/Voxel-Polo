import { lerp, smoothstep } from '../core/math.js';

// The shape of the hills: a few sine waves [x frequency, z frequency, x phase, z phase, weight] over each other.
const WAVES = [[1, 1.3, 0, Math.PI / 2, 1], [2.3, 1.9, 1.7, 0.4, 0.6]];
const DIAGONAL = { frequency: 4.1, weight: 0.3 };
const WEIGHT = WAVES.reduce((s, w) => s + w[4], DIAGONAL.weight);

/**
 * The height of an arena's ground as pure numbers (no rendering, so the LAN server can use it for the open world):
 * flat around the stadium, rolling hills further out, an optional lake, and optionally single hills (bumps) and
 * rivers cut into the ground.
 * cfg (CONFIG.arenas.*.terrain): { fixed?, flat: { a, b, x?, z? }, hills: { amplitude, scale, from, full },
 * lake?: { x, z, rx, rz, depth, shore: [inner, outer], level }, bumps?: [{ x, z, rx, rz, height, shape, rim? }],
 * water?: { level, bed, bank } }. Sizes follow the pitch `scale` unless `fixed`.
 * `origin` moves the bumps (they are given in city metres); `rivers` are polylines in world metres: { width, points, closed }.
 * `clear` { a, b, fade } keeps the ground flat (at 0) inside that ellipse round (0, 0), easing back over `fade` metres:
 * the square of an arena in a hilly city.
 */
export class TerrainShape {
  constructor(cfg, scale, { origin = [0, 0], rivers = [], clear = null } = {}) {
    const k = cfg.fixed ? 1 : scale;
    this.flat = { a: cfg.flat.a * k, b: cfg.flat.b * k, x: (cfg.flat.x ?? 0) * k, z: (cfg.flat.z ?? 0) * k };
    this.hills = cfg.hills;
    this.lake = cfg.lake ? { ...cfg.lake, x: cfg.lake.x * k, z: cfg.lake.z * k } : null;
    this.bumps = (cfg.bumps ?? []).map((b) => ({ ...b, x: b.x + origin[0], z: b.z + origin[1] }));
    this.water = cfg.water ?? null;
    this.rivers = this.water ? rivers.map((r) => riverData(r, r.width / 2 + this.water.bank)) : [];
    this.clear = clear;
  }

  /** 0 in the middle of the flat valley, 1 on its edge, growing outwards. */
  flatRatio(x, z) {
    return Math.sqrt(((x - this.flat.x) / this.flat.a) ** 2 + ((z - this.flat.z) / this.flat.b) ** 2);
  }

  heightAt(x, z) {
    const H = this.hills;
    const s = H.scale;
    let n = DIAGONAL.weight * Math.sin((x + z) * s * DIAGONAL.frequency);
    for (const [fx, fz, px, pz, w] of WAVES) n += w * Math.sin(x * s * fx + px) * Math.sin(z * s * fz + pz);
    let h = ((n / WEIGHT) * 0.5 + 0.5) * H.amplitude * smoothstep(H.from, H.full, this.flatRatio(x, z));
    for (const b of this.bumps) h += bumpHeight(b, x, z);
    const C = this.clear;
    if (C && h !== 0) {
      const r = Math.sqrt((x / C.a) ** 2 + (z / C.b) ** 2);
      if (r < 1 + C.fade / Math.min(C.a, C.b)) h *= smoothstep(1, 1 + C.fade / Math.min(C.a, C.b), r);
    }
    const L = this.lake;
    if (L) {
      const d = ((x - L.x) / L.rx) ** 2 + ((z - L.z) / L.rz) ** 2;
      if (d < L.shore[1]) h = lerp(-L.depth, h, smoothstep(L.shore[0], L.shore[1], d));
    }
    if (this.rivers.length) {
      const W = this.water;
      const d = this.riverEdge(x, z);
      if (d < W.bank) h = d < 0 ? lerp(W.level, W.bed, smoothstep(0, W.bank, -d)) : Math.min(h, lerp(W.level, h, smoothstep(0, W.bank, d)));
    }
    return h;
  }

  /** Metres from the nearest river bank: negative in the water. Infinity far from every river. */
  riverEdge(x, z) {
    let best = Infinity;
    for (const r of this.rivers) {
      if (x < r.box[0] || x > r.box[2] || z < r.box[1] || z > r.box[3]) continue;
      const pts = r.points;
      const last = r.closed ? pts.length : pts.length - 1;
      for (let i = 0; i < last; i++) {
        const [ax, az] = pts[i];
        const [bx, bz] = pts[(i + 1) % pts.length];
        const ex = bx - ax;
        const ez = bz - az;
        const t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez)));
        const d = Math.hypot(x - ax - ex * t, z - az - ez * t) - r.width / 2;
        if (d < best) best = d;
      }
    }
    return best;
  }

  /** In a river or a moat. */
  waterAt(x, z) {
    return this.rivers.length > 0 && this.riverEdge(x, z) < 0;
  }
}

function riverData(river, margin) {
  const xs = river.points.map((p) => p[0]);
  const zs = river.points.map((p) => p[1]);
  const box = [Math.min(...xs) - margin, Math.min(...zs) - margin, Math.max(...xs) + margin, Math.max(...zs) + margin];
  return { width: river.width, points: river.points, closed: !!river.closed, box };
}

/** One single hill: a round dome, a pointed cone (a mound) or a mesa with steep sides and a flat top. */
function bumpHeight(b, x, z) {
  const d = Math.sqrt(((x - b.x) / b.rx) ** 2 + ((z - b.z) / b.rz) ** 2);
  if (d >= 1) return 0;
  if (b.shape === 'cone') return b.height * (1 - d);
  if (b.shape === 'mesa') return b.height * (1 - smoothstep(b.rim, 1, d));
  return b.height * (1 - smoothstep(0, 1, d));
}
