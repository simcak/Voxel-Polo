// Solid bodies as plain data, shared by the pitch (target frames, benches) and the open world (houses, towers, walls).
// No rendering: the LAN server runs this too.
//   box:      { type: 'box', center, half, yaw }            a box turned by `yaw` around the vertical
//   cylinder: { type: 'cylinder', center, radius, half }   upright, `half` = half its height

const local = { x: 0, y: 0, z: 0 };

/**
 * Distance from a point to the surface of a box turned by `yaw` around the vertical; `out` becomes the unit
 * direction from the box to the point. Inside the box it is negative and `out` points out the nearest face.
 */
export function boxOffset(box, pos, out) {
  const cos = Math.cos(box.yaw);
  const sin = Math.sin(box.yaw);
  const dx = pos.x - box.center.x;
  const dz = pos.z - box.center.z;
  local.x = dx * cos - dz * sin;
  local.y = pos.y - box.center.y;
  local.z = dx * sin + dz * cos;
  const h = box.half;
  const ox = local.x - Math.max(-h.x, Math.min(h.x, local.x));
  const oy = local.y - Math.max(-h.y, Math.min(h.y, local.y));
  const oz = local.z - Math.max(-h.z, Math.min(h.z, local.z));
  let d = Math.hypot(ox, oy, oz);
  if (d > 1e-6) {
    out.set(ox / d, oy / d, oz / d);
  } else {
    // Inside: out through the face that is closest.
    const gaps = [h.x - Math.abs(local.x), h.y - Math.abs(local.y), h.z - Math.abs(local.z)];
    const axis = gaps.indexOf(Math.min(...gaps));
    const keys = ['x', 'y', 'z'];
    out.set(0, 0, 0).setComponent(axis, Math.sign(local[keys[axis]]) || 1);
    d = -gaps[axis];
  }
  out.set(out.x * cos + out.z * sin, out.y, -out.x * sin + out.z * cos);
  return d;
}

/** Distance from a point to the surface of an upright cylinder; `out` becomes the unit direction away from it. */
export function cylinderOffset(c, pos, out) {
  const dx = pos.x - c.center.x;
  const dz = pos.z - c.center.z;
  const r = Math.hypot(dx, dz);
  const y = pos.y - c.center.y;
  const nx = r > 1e-6 ? dx / r : 1;
  const nz = r > 1e-6 ? dz / r : 0;
  const side = r - c.radius;
  const vertical = Math.abs(y) - c.half;
  if (side > 0 || vertical > 0) {
    const ox = Math.max(0, side);
    const oy = Math.max(0, vertical) * Math.sign(y);
    const d = Math.hypot(ox, oy);
    out.set((nx * ox) / d, oy / d, (nz * ox) / d);
    return d;
  }
  if (side > vertical) {
    out.set(nx, 0, nz);
    return side;
  }
  out.set(0, Math.sign(y) || 1, 0);
  return vertical;
}

export function solidOffset(solid, pos, out) {
  return solid.type === 'cylinder' ? cylinderOffset(solid, pos, out) : boxOffset(solid, pos, out);
}

/** Horizontal reach of a solid from its centre (for the grid and quick range tests). */
export function solidReach(solid) {
  return solid.type === 'cylinder' ? solid.radius : Math.hypot(solid.half.x, solid.half.z);
}

/**
 * Pushes a point on the ground sideways out of a solid standing there (a walker, a dropped scooter): only across,
 * never up onto a roof or down into the ground. Returns true when it moved.
 */
export function pushOutFlat(solid, pos, radius) {
  const h = solid.type === 'cylinder' ? solid.half : solid.half.y;
  if (Math.abs(pos.y - solid.center.y) > h + radius) return false;
  const dx = pos.x - solid.center.x;
  const dz = pos.z - solid.center.z;
  if (solid.type === 'cylinder') {
    const r = Math.hypot(dx, dz);
    const reach = solid.radius + radius;
    if (r >= reach) return false;
    const k = r > 1e-6 ? reach / r : 0;
    pos.x = solid.center.x + (k ? dx * k : reach);
    pos.z = solid.center.z + (k ? dz * k : 0);
    return true;
  }
  const cos = Math.cos(solid.yaw);
  const sin = Math.sin(solid.yaw);
  let lx = dx * cos - dz * sin;
  let lz = dx * sin + dz * cos;
  const gx = solid.half.x + radius - Math.abs(lx);
  const gz = solid.half.z + radius - Math.abs(lz);
  if (gx <= 0 || gz <= 0) return false;
  if (gx < gz) lx += Math.sign(lx || 1) * gx;
  else lz += Math.sign(lz || 1) * gz;
  pos.x = solid.center.x + lx * cos + lz * sin;
  pos.z = solid.center.z - lx * sin + lz * cos;
  return true;
}

/** Removes the part of `vel` that points against `normal` (sliding along a wall). */
export function removeInto(vel, normal) {
  if (!vel) return;
  const into = vel.dot(normal);
  if (into < 0) vel.addScaledVector(normal, -into);
}

/** Pushes `pos` out along the unit normal `normal` by `depth` and bounces `vel` off; returns the speed into it. */
export function bounceOff(pos, vel, normal, depth, restitution) {
  pos.addScaledVector(normal, depth);
  const into = vel ? vel.dot(normal) : 0;
  if (into >= 0) return 0;
  vel.addScaledVector(normal, -into * (1 + restitution));
  return -into;
}

/** Solids sorted into square cells of `cell` metres on the ground, so a query only looks at what is near. */
export class SolidGrid {
  constructor(cell) {
    this.cell = cell;
    this.cells = new Map();
    this.stamp = 0;
    this.found = [];
  }

  key(i, j) {
    return (i + 32768) * 65536 + (j + 32768);
  }

  add(solid) {
    const r = solidReach(solid);
    const { cell } = this;
    for (let i = Math.floor((solid.center.x - r) / cell); i <= Math.floor((solid.center.x + r) / cell); i++) {
      for (let j = Math.floor((solid.center.z - r) / cell); j <= Math.floor((solid.center.z + r) / cell); j++) {
        const k = this.key(i, j);
        if (!this.cells.has(k)) this.cells.set(k, []);
        this.cells.get(k).push(solid);
      }
    }
    solid.seen = 0;
  }

  /** Every solid that may be within `range` of (x, z). The array is reused by the next call. */
  near(x, z, range) {
    const { cell } = this;
    const found = this.found;
    found.length = 0;
    const stamp = ++this.stamp;
    for (let i = Math.floor((x - range) / cell); i <= Math.floor((x + range) / cell); i++) {
      for (let j = Math.floor((z - range) / cell); j <= Math.floor((z + range) / cell); j++) {
        const list = this.cells.get(this.key(i, j));
        if (!list) continue;
        for (const s of list) {
          if (s.seen === stamp) continue;
          s.seen = stamp;
          found.push(s);
        }
      }
    }
    return found;
  }
}
