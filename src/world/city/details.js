import * as THREE from 'three';
import { CONFIG } from '../../config.js';
import { columns, hash, longWalls, rows } from './facades.js';

// The details of a city close to the camera (see CityDetail), as plain boxes: { p (bottom centre), s, yaw, c }.
// Nothing here is solid: the details only dress up the plain buildings of the plan.

const D = CONFIG.detail;
const H = D.house;
const COLORS = D.colors;
const shade = new THREE.Color();

/** A box `depth` thick standing out of a wall facing `yaw`, `along` metres along it from `at`, its bottom at `y`. */
function onWall(out, at, yaw, along, y, [w, h], depth, c) {
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  out.push({ p: new THREE.Vector3(at[0] + along * cos + (Math.sin(yaw) * depth) / 2, y, at[1] - along * sin + (Math.cos(yaw) * depth) / 2), s: [w, h, depth], yaw, c });
}

/**
 * A house's details: windows with shutters on every storey of its long walls, a door (or, for an insula, shop fronts)
 * on the street, a cornice under the roof, sometimes a chimney (gable roofs) or balconies (insulae).
 */
export function houseDetails(house, index, out) {
  const { ground } = house;
  const wallTop = house.y + house.h;
  shade.set(house.wall).multiplyScalar(H.shutterShade);
  const shutter = `#${shade.getHexString()}`;
  const [ww, wh] = H.window;
  longWalls(house).forEach((wall, side) => {
    for (const [column, offset] of columns(wall.length).entries()) {
      for (const [row, centre] of rows(wallTop - ground).entries()) {
        const y = ground + centre - wh / 2;
        onWall(out, wall.at, wall.yaw, offset, y, [ww, wh], H.inset * 2, COLORS.glass);
        for (const s of [-1, 1]) onWall(out, wall.at, wall.yaw, offset + s * (ww / 2 + (ww * H.shutter) / 2), y, [ww * H.shutter, wh, H.inset * 3], H.inset * 3, shutter);
        if (house.style === 'insula' && hash(index, side, row, column, 1) < H.balcony) {
          onWall(out, wall.at, wall.yaw, offset, y - H.sill, [ww + 2 * ww * H.shutter, H.balconySize[1]], H.balconySize[0], COLORS.timber);
        }
      }
      if (side === 0 && house.style === 'insula') {
        onWall(out, wall.at, wall.yaw, offset, ground, H.shop, H.inset * 2, COLORS.door);
      }
    }
    if (side === 0 && house.style !== 'insula') onWall(out, wall.at, wall.yaw, 0, ground, H.door, H.inset * 2, COLORS.door);
  });
  out.push({ p: new THREE.Vector3(house.x, wallTop - H.cornice, house.z), s: [house.w + 2 * H.cornice, H.cornice * 0.7, house.d + 2 * H.cornice], yaw: house.yaw, c: COLORS.cornice });
  if (house.roof === 'gable' && hash(index, 2) < H.chimney) {
    const [cw, ch] = H.chimneySize;
    const lx = (hash(index, 3) - 0.5) * house.w * 0.5;
    out.push({ p: new THREE.Vector3(house.x + lx * Math.cos(house.yaw), wallTop, house.z - lx * Math.sin(house.yaw)), s: [cw, ch + Math.min(house.w, house.d) * 0.3, cw], yaw: house.yaw, c: shutter });
  }
}

/** Battlements along the top of a stretch of town wall. */
export function wallDetails(top, out, color) {
  const [mw, mh] = D.wall.merlon;
  const count = Math.floor(top.length / D.wall.every);
  const cos = Math.cos(top.yaw);
  const sin = Math.sin(top.yaw);
  for (let k = 0; k < count; k++) {
    const along = (k - (count - 1) / 2) * D.wall.every; // the wall runs along its own z
    out.push({ p: new THREE.Vector3(top.x + along * sin, top.y, top.z + along * cos), s: [top.thickness * 1.02, mh, mw], yaw: top.yaw, c: color });
  }
}

/**
 * Extra crowns round a round tree (close up it looks fuller): { p, s, c } for a crown of radius 1. `crown`: the radius
 * and the height of the tree's own crown (× its size).
 */
export function treeDetails(tree, index, out, crown) {
  if (tree.shape !== 'round') return;
  const radius = crown.size * tree.s;
  for (let k = 0; k < D.tree.blobs; k++) {
    const a = hash(index, k) * Math.PI * 2;
    const r = radius * D.tree.spread;
    const y = tree.y + crown.lift * tree.s - radius * D.tree.spread * hash(index, k, 1);
    out.push({ p: new THREE.Vector3(tree.x + Math.cos(a) * r, y, tree.z + Math.sin(a) * r), s: radius * D.tree.size, c: tree.c });
  }
}
