import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { glowMaterial, voxelMaterials } from './materials.js';
import { DRAW_ORDER } from './Renderer.js';
import { teamKit } from '../rules/kits.js';
import { voxelize } from './voxels.js';

// Models of the balls (the Comet, missiles, beacons) and blob shadows (riders live in riderModel.js, goals in
// world/Goals.js). Every model faces +Z; one unit is one metre.

const P = CONFIG.palette;
const V = CONFIG.voxels;
const BM = CONFIG.ballModels;
const geo = {
  shadow: new THREE.CircleGeometry(1, 16).rotateX(-Math.PI / 2),
};
const cache = new Map();

/** Voxel geometries built once per key. */
function cached(key, build) {
  if (!cache.has(key)) cache.set(key, build());
  return cache.get(key);
}

/**
 * A group with the lit and the glowing meshes of voxel geometries. `ownGlow`: its glow has its own material
 * (group.userData.glow), so the model can pulse without the others.
 */
function voxelGroup({ solid, glow }, ownGlow = false) {
  const group = new THREE.Group();
  const materials = voxelMaterials();
  if (solid) group.add(Object.assign(new THREE.Mesh(solid, materials.solid), { castShadow: true }));
  if (glow) {
    group.userData.glow = ownGlow ? materials.glow.clone() : materials.glow;
    group.add(new THREE.Mesh(glow, group.userData.glow));
  }
  return group;
}

/** The Comet: a red voxel ball with three glowing seams round it (they pulse: userData.glow). */
export function createComet() {
  const r = CONFIG.balls.comet.radius;
  const C = BM.comet;
  const geometries = cached('comet', () => voxelize([
    { ball: r, color: 'comet' },
    ...[[1, 1, 1], [-1, 1, -1], [1, -1, -1], [-1, -1, 1]].map(([x, y, z]) => ({ ball: r * C.patches, at: [x * r * 0.6, y * r * 0.6, z * r * 0.6], color: 'shade', paint: true })),
    ...['x', 'y', 'z'].map((axis) => ({ tube: r * 1.2, length: C.seam, axis, color: 'seam', paint: true })),
  ], C.colors, V.size.ball, V));
  return voxelGroup(geometries, true);
}

/** A missile facing +Z: body, a red nose, fins in the team colour, a glowing nozzle and (in flight) a flame. */
export function createMissile(team, flame = true) {
  const L = CONFIG.missiles.look;
  const [size, reach] = L.fin;
  const back = -L.length / 2;
  const geometries = cached(`missile|${team}`, () => voxelize([
    { tube: L.radius, length: L.length, axis: 'z', color: 'body' },
    { tube: L.radius, tip: 0, length: L.nose, axis: 'z', at: [0, 0, (L.length + L.nose) / 2], color: 'tip' },
    { tube: L.radius * 1.2, length: V.size.ball, axis: 'z', at: [0, 0, L.length / 4], color: 'band', paint: true },
    { box: [2 * (L.radius + reach), V.size.ball, size], at: [0, 0, back + size / 2], color: 'team' },
    { box: [V.size.ball, 2 * (L.radius + reach), size], at: [0, 0, back + size / 2], color: 'team' },
    { tube: L.radius * 0.6, length: V.size.ball * 2, axis: 'z', at: [0, 0, back], color: 'flame' },
  ], { ...BM.missile.colors, team: teamKit(team).color }, V.size.ball, V));
  const group = voxelGroup(geometries);
  if (flame) {
    const [radius, length] = L.flame;
    const material = cached('missileFlame', () => glowMaterial(P.missileFlame, BM.missile.colors.flame.glow, { additive: true }));
    const glow = new THREE.Mesh(new THREE.ConeGeometry(radius, length, 6).rotateX(-Math.PI / 2), material);
    glow.position.z = back - length / 2;
    group.add(glow);
  }
  return group;
}

/** A beacon: a glowing core in a spinning ring, in a column of light. */
export function createBeacon() {
  const L = CONFIG.beacons.look;
  const group = new THREE.Group();
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(L.core, 0), glowMaterial(P.beaconCore, L.glow[0]));
  const ring = new THREE.Mesh(new THREE.TorusGeometry(L.ring[0], L.ring[1], 6, 24), glowMaterial(P.beacon, L.glow[1]));
  const column = new THREE.Mesh(
    new THREE.CylinderGeometry(L.column[0], L.column[0], L.column[1], 10, 1, true),
    glowMaterial(P.beacon, 1, { additive: true, opacity: L.opacity }),
  );
  column.material.side = THREE.DoubleSide;
  group.add(core, ring, column);
  return { group, core, ring, column };
}

const shadowMaterial = new THREE.MeshBasicMaterial({
  color: P.shadow,
  transparent: true,
  opacity: CONFIG.graphics.shadowOpacity,
  depthWrite: false,
});

/** Blob shadow: cheap, readable altitude cue for everything that flies. */
export function createShadow(size) {
  const m = new THREE.Mesh(geo.shadow, shadowMaterial);
  m.userData.size = size;
  m.renderOrder = DRAW_ORDER.shadow;
  return m;
}

/** Puts a blob shadow on the grass (or the water) under `pos`. */
export function placeShadow(shadow, pos, pitch = null) {
  const ground = pitch ? pitch.surfaceAt(pos) : 0;
  const s = shadow.userData.size * Math.max(0.35, 1 - (pos.y - ground) / 70);
  shadow.position.set(pos.x, ground + CONFIG.graphics.shadowLift, pos.z);
  shadow.scale.set(s, 1, s);
}
