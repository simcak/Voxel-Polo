import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { toon, unlit } from './materials.js';
import { createMissile } from './models.js';
import { mergeGeometries, paint } from '../world/geometry.js';

// The racing jet scooter under every rider, built from CONFIG.scooter and the parts of the garage (CONFIG.garage): one
// mesh for the whole body (vertex colours), the flames of the rear and the lift jets, and (for roles with missiles) the
// missiles on the rails.
// Faces +Z, origin = the seat, one unit = one metre (the rider's root scales it with graphics.riderScale).

const S = CONFIG.scooter;
const J = S.jets;
const GA = CONFIG.garage;
const CYLINDER_SEGMENTS = 10;
const FLAME_SEGMENTS = 8;
const bodies = new Map();   // kit colours and parts → merged body geometry, shared by every rider with them
const flames = new Map();   // colour → flame material

/** One part of CONFIG.scooter.parts as a geometry in scooter space. */
function partGeometry(part, x) {
  const [, y = 0, z = 0] = part.at;
  if (part.profile) {
    const shape = new THREE.Shape(part.profile.map(([pz, py]) => new THREE.Vector2(pz, py)));
    return new THREE.ExtrudeGeometry(shape, { depth: part.width, bevelEnabled: false })
      .rotateY(-Math.PI / 2) // the outline's x runs along +z, the extrusion across -x…
      .translate(x + part.width / 2, 0, 0); // …centred on x
  }
  if (part.cylinder) {
    const g = new THREE.CylinderGeometry(part.cylinder, part.cylinder, part.length, CYLINDER_SEGMENTS);
    if (part.axis === 'z') g.rotateX(Math.PI / 2);
    else if (part.axis === 'x') g.rotateZ(Math.PI / 2);
    return g.translate(x, y, z);
  }
  return new THREE.BoxGeometry(...part.size).translate(x, y, z);
}

/** The parts of the body for a loadout of the garage: scooter.parts without the hidden ones, plus the added ones. */
function bodyParts(loadout) {
  const looks = GA.slots.map((slot) => GA.parts[slot][loadout?.[slot]]?.look).filter(Boolean);
  const hidden = new Set(looks.flatMap((l) => l.hide ?? []));
  return [...S.parts.filter((p) => !hidden.has(p.id)), ...looks.flatMap((l) => l.add ?? [])];
}

/**
 * The scooter body for a kit ({ color, light, shade }, a skin may add `colors` for the other parts) and the parts of a
 * loadout as one geometry with vertex colours.
 */
function bodyGeometry(kit, loadout) {
  const key = JSON.stringify([kit.color, kit.light, kit.shade, kit.colors ?? null, loadout ?? null]);
  if (!bodies.has(key)) {
    const colors = { ...S.colors, ...kit.colors, team: kit.color, teamLight: kit.light, teamShade: kit.shade };
    const list = [];
    for (const part of bodyParts(loadout)) {
      const x = part.at[0];
      for (const side of part.mirror ? [x, -x] : [x]) list.push(paint(partGeometry(part, side), colors[part.color]));
    }
    bodies.set(key, mergeGeometries(list));
  }
  return bodies.get(key);
}

function flameMaterial(color) {
  if (!flames.has(color)) flames.set(color, unlit(color, { transparent: true, opacity: J.opacity, depthWrite: false }));
  return flames.get(color);
}

/**
 * A group of flames, one from each exit, pointing backwards (`axis` 'z') or down ('y'), merged. The group's origin
 * sits on the exits' plane and each flame is one metre long, so its scale along that axis is the flame length.
 */
function flameGroup(exits, axis, color) {
  const list = exits.map(([x, y, z]) => {
    const g = new THREE.ConeGeometry(J.radius, 1, FLAME_SEGMENTS).rotateX(Math.PI).translate(0, -0.5, 0); // base at 0, tip down
    if (axis === 'z') g.rotateX(Math.PI / 2); // tip backwards
    return g.translate(x, axis === 'z' ? y : 0, axis === 'z' ? 0 : z);
  });
  const group = new THREE.Group();
  if (axis === 'z') group.position.z = exits[0][2];
  else group.position.y = exits[0][1];
  group.add(new THREE.Mesh(mergeGeometries(list), flameMaterial(color)));
  return group;
}

/**
 * A scooter in the colours of `kit` (team or warden kit, or a skin) for a rider of `team`, with the parts of `loadout`
 * (CONFIG.garage; stock without it); `missiles`: show the rails' load.
 */
export function createScooter(kit, team, missiles = false, loadout = null) {
  const group = new THREE.Group();
  group.add(new THREE.Mesh(bodyGeometry(kit, loadout), toon('#ffffff', { vertexColors: true })));
  const rear = flameGroup(J.rear, 'z', kit.light);
  const lift = flameGroup(J.lift, 'y', kit.light);
  group.add(rear, lift);
  const rails = missiles
    ? S.rails.map(([x, y, z]) => {
        const m = createMissile(team, false);
        m.position.set(x, y, z);
        group.add(m);
        return m;
      })
    : [];
  return { group, rear, lift, rails };
}
