import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { toon, unlit } from './materials.js';
import { DRAW_ORDER } from './Renderer.js';
import { teamKit } from '../rules/kits.js';

// Mesh factories for balls, missiles, beacons and shadows (riders live in riderModel.js, goals in world/Goals.js).
// Every model faces +Z; one unit is one metre.

const P = CONFIG.palette;
const geo = {
  shadow: new THREE.CircleGeometry(1, 10).rotateX(-Math.PI / 2),
};
const FIN_THICKNESS = 0.02;      // metres: the fins of a missile are thin plates

export function createComet() {
  const r = CONFIG.balls.comet.radius;
  const group = new THREE.Group();
  group.add(new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), toon(P.comet)));
  const seam = new THREE.TorusGeometry(r * 1.01, 0.045, 4, 14);
  const seamMat = toon(P.cometSeam);
  group.add(new THREE.Mesh(seam, seamMat));
  const seam2 = new THREE.Mesh(seam, seamMat);
  seam2.rotation.y = Math.PI / 2;
  group.add(seam2);
  return group;
}

/** A missile facing +Z: body, a red nose, four fins in the team colour and (in flight) a flame. */
export function createMissile(team, flame = true) {
  const L = CONFIG.missiles.look;
  const group = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(L.radius, L.radius, L.length, 8).rotateX(Math.PI / 2), toon(P.missile));
  const nose = new THREE.Mesh(new THREE.ConeGeometry(L.radius, L.nose, 8).rotateX(Math.PI / 2), toon(P.missileTip));
  nose.position.z = (L.length + L.nose) / 2;
  group.add(body, nose);
  const [size, reach] = L.fin;
  const fin = new THREE.BoxGeometry(FIN_THICKNESS, reach, size);
  const finMaterial = toon(teamKit(team).color);
  for (let k = 0; k < 4; k++) {
    const f = new THREE.Mesh(fin, finMaterial);
    const a = (k * Math.PI) / 2;
    f.position.set(Math.sin(a) * (L.radius + reach / 2), Math.cos(a) * (L.radius + reach / 2), -L.length / 2 + size / 2);
    f.rotation.z = -a;
    group.add(f);
  }
  if (flame) {
    const [radius, length] = L.flame;
    const glow = new THREE.Mesh(new THREE.ConeGeometry(radius, length, 6).rotateX(-Math.PI / 2), unlit(P.missileFlame));
    glow.position.z = -(L.length + length) / 2;
    group.add(glow);
  }
  return group;
}

/** A beacon: a glowing core in a spinning ring, in a column of light. */
export function createBeacon() {
  const L = CONFIG.beacons.look;
  const group = new THREE.Group();
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(L.core, 0), unlit(P.beaconCore));
  const ring = new THREE.Mesh(new THREE.TorusGeometry(L.ring[0], L.ring[1], 6, 24), unlit(P.beacon));
  const column = new THREE.Mesh(
    new THREE.CylinderGeometry(L.column[0], L.column[0], L.column[1], 10, 1, true),
    unlit(P.beacon, { transparent: true, opacity: L.opacity, depthWrite: false, side: THREE.DoubleSide }),
  );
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
