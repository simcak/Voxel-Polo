import * as THREE from 'three';
import { CONFIG } from '../../config.js';
import { flat } from '../../render/materials.js';
import { DRAW_ORDER } from '../../render/Renderer.js';
import { gradedGrid } from '../geometry.js';
import { Terrain } from '../Terrain.js';

const LIGHT = CONFIG.detail.ground;
const FIELD_HASH = [127.1, 311.7, 43758.5453];   // a fixed hash picks the colour of each field
const PAVING = 0.5;                               // the arena square is painted over the ground, before the grass (DRAW_ORDER)
const PAVING_SEGMENTS = 96;
const HILL = 2;                                  // metres over the valley floor where grassy slopes take over from the fields

/**
 * The ground of a city's whole map (the same heights as the plan's physics): fields in a patchwork, the towns, the
 * river beds, grassy slopes on the hills, and the paved square round the arena. cfg: CONFIG.arenas.* with a city.
 * The land is drawn twice, into world.outside (City shows one of them): `full`, evenly fine all over, for free flight,
 * and `light` for a match and the menu: just as fine round the arena, coarser and coarser further out (in the fog), a
 * quarter of the triangles. The paved square lies under the arena, so it stays with the arena.
 */
export function cityGround(world, cfg, plan) {
  const terrain = new Terrain(cfg.terrain, 1, plan.terrainOptions);
  const C = terrain.colors;
  const [fx, fz] = cfg.terrain.fieldSize;
  const water = cfg.terrain.water.level;
  const fields = C.fields.map((c) => new THREE.Color(c));
  const high = new THREE.Color(C.high);
  const paint = (x, z, y, out, inside) => {
    if (y < water) return out.set(C.bed);
    if (plan.districts.some((d) => (d.houses || d.paved) && ((x - d.x) / d.a) ** 2 + ((z - d.z) / d.b) ** 2 <= 1)) return out.set(C.town);
    if (!inside || y > HILL) return out.set(C.low).lerp(high, Math.min(1, y / terrain.hills.amplitude));
    const h = Math.sin(Math.floor(x / fx) * FIELD_HASH[0] + Math.floor(z / fz) * FIELD_HASH[1]) * FIELD_HASH[2];
    return out.copy(fields[Math.floor((h - Math.floor(h)) * fields.length)]);
  };
  const material = flat('#ffffff', { vertexColors: true }); // one shader for both
  const { size, segments } = cfg.terrain;
  const full = terrain.mesh(new THREE.PlaneGeometry(size, size, segments, segments).rotateX(-Math.PI / 2), paint, material);
  const light = terrain.mesh(gradedGrid(size, size / segments, LIGHT.near, LIGHT.grow), paint, material);
  full.visible = false;
  world.addOutside(full, light);
  const lake = terrain.buildLake();
  if (lake) world.addOutside(lake);
  // The paved square round the arena, with a smooth edge (the ground mesh is too coarse for one): painted over the
  // ground whatever the depth says, it still writes its depth (as flat as the ground under it), so while the land is
  // left out nothing drawn later (the stars) shows through it. A switched-off depth test would write no depth at all.
  const paving = new THREE.Mesh(
    new THREE.CircleGeometry(1, PAVING_SEGMENTS).scale(plan.plaza.a, plan.plaza.b, 1).rotateX(-Math.PI / 2),
    flat(C.plaza, { depthFunc: THREE.AlwaysDepth }),
  );
  paving.renderOrder = DRAW_ORDER.ground + PAVING;
  world.add(paving);
  return { terrain, full, light };
}
