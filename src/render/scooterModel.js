import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { glowMaterial, voxelMaterials } from './materials.js';
import { createMissile } from './models.js';
import { meshParts, voxelParts } from './voxels.js';
import { mergeGeometries } from '../world/geometry.js';

// The racing jet scooter under every rider: the voxel model of CONFIG.scooter with the parts of the garage
// (CONFIG.garage), its glowing flames, and (for roles with missiles) the missiles on the rails.
// Faces +Z, origin = the seat, one unit = one metre (the rider's root scales it with graphics.riderScale).

const S = CONFIG.scooter;
const J = S.jets;
const GA = CONFIG.garage;
const V = CONFIG.voxels;
const bodies = new Map();   // kit colours and parts → voxel geometries, shared by every rider with them
const flames = new Map();   // kit colours → flame geometry and material
const color = new THREE.Color();

/** The shapes of a loadout of the garage: scooter.parts without the hidden ones, plus the added ones. */
function shapesFor(loadout) {
  const looks = GA.slots.map((slot) => GA.parts[slot][loadout?.[slot]]?.look).filter(Boolean);
  const hidden = new Set(looks.flatMap((l) => l.hide ?? []));
  return [...S.parts.filter((p) => !hidden.has(p.id)), ...looks.flatMap((l) => l.add ?? [])];
}

/** The colours of a scooter in a kit ({ color, light, shade }; a skin may add `colors`). */
function paletteOf(kit) {
  return { ...S.colors, ...kit.colors, team: kit.color, teamLight: kit.light, teamShade: kit.shade, jet: { color: kit.light, glow: S.jetGlow } };
}

function bodyGeometries(kit, loadout) {
  const key = JSON.stringify([kit.color, kit.light, kit.shade, kit.colors ?? null, loadout ?? null]);
  if (!bodies.has(key)) bodies.set(key, voxelParts(shapesFor(loadout), paletteOf(kit), V.size.scooter, V, S.pivots));
  return bodies.get(key);
}

/** A stack of `count` cubes along −z from `size[0]` to `size[1]` wide over `reach` of the flame, coloured `from` → `to`. */
function cubeStack(count, size, reach, from, to) {
  const out = [];
  for (let k = 0; k < count; k++) {
    const t = k / (count - 1);
    const s = size[0] + (size[1] - size[0]) * t;
    const g = new THREE.BoxGeometry(s, s, s * 1.5).rotateZ(k % 2 ? Math.PI / 4 : 0).translate(0, 0, -t * reach);
    const c = color.copy(from).lerp(to, t);
    g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: g.attributes.position.count }, () => [c.r, c.g, c.b]).flat(), 3));
    out.push(g);
  }
  return out;
}

/**
 * One flame, one metre long along −z (its scale along z is the flame length): a white-hot core inside a plume in the
 * kit colour that darkens and tapers away. Every other cube is turned by 45°, so the flame crackles as it spins.
 */
function flameGeometry(kit) {
  const key = `${kit.light}|${kit.color}`;
  if (!flames.has(key)) {
    const r = J.radius;
    const [core, light, team, shade] = [J.core, kit.light, kit.color, kit.shade].map((c) => new THREE.Color(c));
    const cubes = [
      ...cubeStack(J.cubes, [r * 1.1, r * 0.3], J.coreLength, core, light),  // drawn first: the plume blends over it
      ...cubeStack(J.cubes, [r * 1.9, r * 0.5], 1, team, shade),
    ];
    flames.set(key, {
      geometry: mergeGeometries(cubes),
      material: glowMaterial('#ffffff', J.glow, { opacity: J.opacity, vertexColors: true }),
    });
  }
  return flames.get(key);
}

/**
 * A group of flames, one from each exit, pointing backwards (`axis` 'z') or down ('y'). The group's origin sits on
 * the exits' plane, so its scale along that axis is the flame length. Its children spin round their own axis.
 */
function flameGroup(exits, axis, kit) {
  const { geometry, material } = flameGeometry(kit);
  const group = new THREE.Group();
  if (axis === 'z') group.position.z = exits[0][2];
  else group.position.y = exits[0][1];
  for (const [x, y, z] of exits) {
    const flame = new THREE.Mesh(geometry, material);
    if (axis === 'z') flame.position.set(x, y, 0);
    else {
      flame.position.set(x, 0, z);
      flame.rotation.x = -Math.PI / 2; // −z becomes −y: the flame points down
    }
    group.add(flame);
  }
  return group;
}

/**
 * A scooter in the colours of `kit` (team or warden kit, or a skin) for a rider of `team`, with the parts of `loadout`
 * (CONFIG.garage; stock without it); `missiles`: show the rails' load. `parts`: the moving pieces (bars, rudder).
 */
export function createScooter(kit, team, missiles = false, loadout = null) {
  const { group, parts } = meshParts(bodyGeometries(kit, loadout), voxelMaterials(), S.pivots);
  const rear = flameGroup(J.rear, 'z', kit);
  const lift = flameGroup(J.lift, 'y', kit);
  group.add(rear, lift);
  const rails = missiles
    ? S.rails.map(([x, y, z]) => {
        const m = createMissile(team, false);
        m.position.set(x, y, z);
        group.add(m);
        return m;
      })
    : [];
  return { group, rear, lift, rails, parts };
}
