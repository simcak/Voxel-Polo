import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { toon, unlit, pixelTexture } from './materials.js';

// Mesh factories for balls, hoops and shadows (riders live in riderModel.js).
// Every model faces +Z; one unit is one metre.

const P = CONFIG.palette;
const geo = {
  box: new THREE.BoxGeometry(1, 1, 1),
  shadow: new THREE.CircleGeometry(1, 10).rotateX(-Math.PI / 2),
};

function box(material, sx, sy, sz, x, y, z) {
  const m = new THREE.Mesh(geo.box, material);
  m.scale.set(sx, sy, sz);
  m.position.set(x, y, z);
  return m;
}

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

export function createStinger() {
  const r = CONFIG.balls.stinger.radius;
  const group = new THREE.Group();
  const shell = toon(P.stinger);
  group.add(new THREE.Mesh(new THREE.IcosahedronGeometry(r, 0), shell));
  const spike = new THREE.ConeGeometry(0.12, 0.34, 4).translate(0, r + 0.1, 0);
  const axes = [[0, 0, 0], [Math.PI, 0, 0], [Math.PI / 2, 0, 0], [-Math.PI / 2, 0, 0], [0, 0, Math.PI / 2], [0, 0, -Math.PI / 2]];
  for (const [x, y, z] of axes) {
    const m = new THREE.Mesh(spike, shell);
    m.rotation.set(x, y, z);
    group.add(m);
  }
  group.add(new THREE.Mesh(new THREE.TorusGeometry(r * 1.02, 0.07, 4, 12), unlit(P.stingerGlow)));
  return group;
}

export function createGlint() {
  const group = new THREE.Group();
  group.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.17, 0), unlit(P.glint)));
  const wingGeo = new THREE.PlaneGeometry(0.42, 0.2).rotateX(-Math.PI / 2).translate(0.21, 0, 0);
  const wingMat = unlit(P.glintWing, { side: THREE.DoubleSide, transparent: true, opacity: 0.9 });
  const wings = [];
  for (const side of [-1, 1]) {
    const w = new THREE.Mesh(wingGeo, wingMat);
    w.scale.x = side;
    w.position.x = side * 0.1;
    group.add(w);
    wings.push(w);
  }
  // Constant-size sparkle so the tiny ball stays visible from far away.
  const sparkleTex = pixelTexture(7, 7, (ctx) => {
    ctx.fillStyle = P.glint;
    ctx.fillRect(3, 0, 1, 7);
    ctx.fillRect(0, 3, 7, 1);
    ctx.fillRect(2, 2, 3, 3);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(3, 3, 1, 1);
  });
  const sparkle = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: sparkleTex, sizeAttenuation: false, fog: false, transparent: true, depthWrite: false }),
  );
  sparkle.scale.setScalar(0.05);
  group.add(sparkle);
  return { group, wings, sparkle };
}

/** One goal hoop from pitch data; the ring material is passed in so it can be tinted. */
export function createHoop(hoop, ringMaterial) {
  const { hoopTube } = CONFIG.pitch;
  const { pos, radius, team } = hoop;
  const group = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.TorusGeometry(radius + hoopTube, hoopTube, 5, 22), ringMaterial);
  ring.rotation.y = Math.PI / 2;
  ring.position.copy(pos);
  const postHeight = pos.y - radius - hoopTube;
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.3, postHeight, 6), toon(CONFIG.teams[team].color));
  post.position.set(pos.x, postHeight / 2, pos.z);
  const base = box(toon(P.stand), 1.3, 0.5, 1.3, pos.x, 0.25, pos.z);
  group.add(ring, post, base);
  return { group, ring };
}

const shadowMaterial = new THREE.MeshBasicMaterial({
  color: P.shadow,
  transparent: true,
  opacity: CONFIG.graphics.shadowOpacity,
  depthWrite: false,
  polygonOffset: true,
  polygonOffsetFactor: -4,
  polygonOffsetUnits: -4,
});

/** Blob shadow: cheap, readable altitude cue for everything that flies. */
export function createShadow(size) {
  const m = new THREE.Mesh(geo.shadow, shadowMaterial);
  m.userData.size = size;
  m.renderOrder = 1;
  return m;
}

/** Puts a blob shadow on the floor under `pos` (grass, a pit or tunnel floor, a hill in the ring). */
export function placeShadow(shadow, pos, pitch = null) {
  const ground = pitch ? pitch.groundAt(pos) : 0;
  const s = shadow.userData.size * Math.max(0.35, 1 - (pos.y - ground) / 70);
  shadow.position.set(pos.x, ground + 0.06, pos.z);
  shadow.scale.set(s, 1, s);
}
