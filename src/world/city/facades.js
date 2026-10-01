import { CONFIG } from '../../config.js';

// Where the windows of a house go, as plain numbers (shared by the lit windows at night and the details of LOD).
// A house record comes from the city plan: { x, y, z, ground, w, d, h, yaw, along } (y the foot of its walls, which
// reach into the ground, `ground` the height of the ground under it).

const H = CONFIG.detail.house;

/** A fixed pseudo-random 0..1 for a few whole numbers (the same on every page). */
export function hash(...ns) {
  let h = 2166136261;
  for (const n of ns) h = Math.imul(h ^ (n | 0), 16777619);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/**
 * The two long walls of a house (the street front and the back): for each, the middle of the wall at its foot in
 * world metres, the yaw it faces, its length and the house's local axis along it.
 */
export function longWalls(house) {
  const { x, z, w, d, yaw, along } = house;
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  const at = (lx, lz) => [x + lx * cos + lz * sin, z - lx * sin + lz * cos];
  if (along === 'x') return [1, -1].map((side) => ({ at: at(0, (side * d) / 2), yaw: yaw + (side > 0 ? 0 : Math.PI), length: w, side }));
  return [1, -1].map((side) => ({ at: at((side * w) / 2, 0), yaw: yaw + (side * Math.PI) / 2, length: d, side }));
}

/** Window centres along a wall of `length`: offsets from its middle. */
export function columns(length) {
  const usable = length - 2 * H.margin;
  if (usable < 0) return [];
  const count = Math.floor(usable / H.spacing) + 1;
  return Array.from({ length: count }, (_, k) => (k - (count - 1) / 2) * H.spacing);
}

/** Heights (over the ground) of the window rows of a house whose walls rise `height` over the ground. */
export function rows(height) {
  const out = [];
  for (let y = H.ground + H.storey; y + H.sill + H.window[1] <= height - H.cornice; y += H.storey) out.push(y + H.sill + H.window[1] / 2);
  return out;
}

/** Every window of a house: { x, y, z, yaw, row, column, side } (y its middle, facing yaw). */
export function windowsOf(house) {
  const { ground } = house;
  const out = [];
  longWalls(house).forEach((wall, side) => {
    const cos = Math.cos(wall.yaw);
    const sin = Math.sin(wall.yaw);
    columns(wall.length).forEach((offset, column) => {
      rows(house.y + house.h - ground).forEach((height, row) => {
        // Along the wall is the wall's own x: (cos, -sin) of the yaw it faces.
        out.push({ x: wall.at[0] + offset * cos, y: ground + height, z: wall.at[1] - offset * sin, yaw: wall.yaw, row, column, side });
      });
    });
  });
  return out;
}
