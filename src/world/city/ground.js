import * as THREE from 'three';
import { flat } from '../../render/materials.js';
import { DRAW_ORDER } from '../../render/Renderer.js';
import { Terrain } from '../Terrain.js';

const FIELD_HASH = [127.1, 311.7, 43758.5453];   // a fixed hash picks the colour of each field
const PAVING = 0.5;                               // the arena square is painted over the ground, before the grass (DRAW_ORDER)
const PAVING_SEGMENTS = 96;
const HILL = 2;                                  // metres over the valley floor where grassy slopes take over from the fields

/**
 * The ground of a city's whole map (the same heights as the plan's physics): fields in a patchwork, the towns, the
 * river beds, grassy slopes on the hills, and the paved square round the arena. cfg: CONFIG.arenas.* with a city.
 */
export function cityGround(world, cfg, plan) {
  const terrain = new Terrain(cfg.terrain, 1, plan.terrainOptions);
  const C = terrain.colors;
  const [fx, fz] = cfg.terrain.fieldSize;
  const water = cfg.terrain.water.level;
  const fields = C.fields.map((c) => new THREE.Color(c));
  const high = new THREE.Color(C.high);
  terrain.build(world, (x, z, y, out, inside) => {
    if (y < water) return out.set(C.bed);
    if (plan.districts.some((d) => (d.houses || d.paved) && ((x - d.x) / d.a) ** 2 + ((z - d.z) / d.b) ** 2 <= 1)) return out.set(C.town);
    if (!inside || y > HILL) return out.set(C.low).lerp(high, Math.min(1, y / terrain.hills.amplitude));
    const h = Math.sin(Math.floor(x / fx) * FIELD_HASH[0] + Math.floor(z / fz) * FIELD_HASH[1]) * FIELD_HASH[2];
    return out.copy(fields[Math.floor((h - Math.floor(h)) * fields.length)]);
  });
  // The paved square round the arena, with a smooth edge (the ground mesh is too coarse for one).
  const paving = new THREE.Mesh(
    new THREE.CircleGeometry(1, PAVING_SEGMENTS).scale(plan.plaza.a, plan.plaza.b, 1).rotateX(-Math.PI / 2),
    flat(C.plaza, { depthTest: false, depthWrite: false }),
  );
  paving.renderOrder = DRAW_ORDER.ground + PAVING;
  world.add(paving);
  return terrain;
}
