import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { voxelMaterials } from './materials.js';
import { voxelize } from './voxels.js';
import { createScooter } from './scooterModel.js';
import { kitOf } from '../rules/kits.js';

// A rider on a jet scooter: a skeleton of joints (plain Groups that RiderView turns, see riderPoses.js), each with
// the voxel shapes of its body part from CONFIG.rider. Faces +Z, origin = the seat, one unit = one metre.

const R = CONFIG.rider;
const SK = R.skeleton;
const V = CONFIG.voxels;
const P = CONFIG.palette;
const geometries = new Map(); // part, role and colours → { solid, glow }, shared by every rider who looks the same

// 3×5 pixel digits for jersey numbers, top row first.
const DIGITS = ['111101101101111', '010110010010111', '111001111100111', '111001111001111', '101101111001001', '111100111001111', '111100111101111', '111001001001001', '111101111101111', '111101111001111'];

/** The jersey number as paint shapes on the back and the chest (CONFIG.rider.numbers). */
function numberShapes(number) {
  const digit = DIGITS[number % 10];
  const out = [];
  for (const { at, pixel, color, face } of R.numbers) {
    for (let i = 0; i < 15; i++) {
      if (digit[i] !== '1') continue;
      const col = (i % 3) - 1;  // −1, 0, 1 as seen on the shirt
      const row = Math.floor(i / 3) - 2;
      // Seen from behind (face −1) the rider's left (+x) is on the left of the picture; from the front, on the right.
      out.push({ box: [pixel, pixel, V.size.rider * 2], at: [at[0] + face * col * pixel, at[1] - row * pixel, at[2]], color, paint: true });
    }
  }
  return out;
}

/** The same shapes on the other side (x → −x): the right arm and leg from the left ones. */
const mirrored = (shapes) => shapes.map((s) => ({ ...s, at: s.at ? [-s.at[0], ...s.at.slice(1)] : s.at }));

/** The colours of a rider: the kit, a skin and hair by `variant`, CONFIG.rider.colors and the role's own ones. */
function paletteOf(kit, variant, look) {
  const named = {
    ...R.colors, ...look.colors,
    kit: kit.color, kitLight: kit.light, kitShade: kit.shade,
    skin: P.skin[variant % P.skin.length], hair: P.hair[(variant * 3 + 1) % P.hair.length],
  };
  // A colour may name another one ('hair'): look it up.
  for (const [k, v] of Object.entries(named)) if (typeof v === 'string' && v in named) named[k] = named[v];
  return named;
}

/** The voxel geometries of one body part, cached. */
function partGeometry(part, look, palette, extra = [], flip = false) {
  const key = JSON.stringify([part, look.id, palette, extra.length && extra, flip]);
  if (!geometries.has(key)) {
    let shapes = [...R.parts[part].filter((s) => !look.hide?.includes(s.id)), ...(look.add?.[part] ?? []), ...extra];
    if (flip) shapes = mirrored(shapes);
    geometries.set(key, voxelize(shapes, palette, V.size.rider, V));
  }
  return geometries.get(key);
}

/** A joint at `at` in `parent` with the meshes of its body part. */
function joint(parent, at, { solid, glow }) {
  const group = new THREE.Group();
  group.position.set(...at);
  const materials = voxelMaterials();
  if (solid) group.add(Object.assign(new THREE.Mesh(solid, materials.solid), { castShadow: true, receiveShadow: true }));
  if (glow) group.add(new THREE.Mesh(glow, materials.glow));
  parent.add(group);
  return group;
}

/**
 * Builds one rider on his scooter. `number` is the jersey number, `variant` picks skin and hair, `scooterSkin` (a kit
 * of CONFIG.scooter.skins) paints the scooter instead of the team kit, `loadout` gives it the parts of the garage.
 * Returns the root plus every joint the animator moves and the scooter's moving parts.
 */
export function createRiderModel({ team, role, number, variant = 0, scooterSkin = null, loadout = null }) {
  const kit = kitOf(team, role);
  const look = { id: role, ...(R.roles[role] ?? {}) };
  const palette = paletteOf(kit, variant, look);
  const part = (name, extra, flip) => partGeometry(name, look, palette, extra, flip);

  const root = new THREE.Group();
  root.scale.setScalar(CONFIG.graphics.riderScale);
  const body = new THREE.Group(); // tricks, stun tumble, drift swing
  root.add(body);
  const scooter = createScooter(scooterSkin ?? kit, team, !!CONFIG.roles[role]?.missiles, loadout);
  body.add(scooter.group);
  const figure = new THREE.Group();
  body.add(figure);

  const hips = joint(figure, SK.hips, {});
  const spine = joint(figure, SK.spine, part('spine', numberShapes(number)));
  const head = joint(spine, SK.head, part('head'));
  const cape = joint(spine, SK.cape, part('cape'));
  const legs = {};
  const arms = {};
  for (const [name, side] of [['L', 1], ['R', -1]]) {
    const flip = side < 0;
    const hip = joint(hips, [side * SK.hip[0], SK.hip[1], SK.hip[2]], part('thigh', [], flip));
    const knee = joint(hip, [0, -SK.thigh, 0], part('shin', [], flip));
    legs[name] = { hip, knee };
    const shoulder = joint(spine, [side * SK.shoulder[0], SK.shoulder[1], SK.shoulder[2]], part('upperArm', [], flip));
    const elbow = joint(shoulder, [0, -SK.upperArm, 0], part('foreArm', [], flip));
    arms[name] = { shoulder, elbow };
  }
  return { root, body, scooter, figure, hips, spine, head, legs, arms, cape };
}
