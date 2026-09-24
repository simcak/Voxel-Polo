import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { toon, unlit, pixelTexture } from './materials.js';

// Mesh factories. Every model faces +Z; one unit is one metre.
// Shared geometries keep memory low: parts are scaled copies of one box.

const P = CONFIG.palette;
const geo = {
  box: new THREE.BoxGeometry(1, 1, 1),
  handle: new THREE.CylinderGeometry(0.055, 0.07, 2.4, 6).rotateX(Math.PI / 2),
  bristles: new THREE.ConeGeometry(0.3, 0.95, 7).rotateX(Math.PI / 2),
  bat: new THREE.CylinderGeometry(0.1, 0.05, 0.95, 6).translate(0, 0.45, 0),
  cape: new THREE.PlaneGeometry(0.46, 0.72).translate(0, -0.36, 0),
  shadow: new THREE.CircleGeometry(1, 10).rotateX(-Math.PI / 2),
};

function box(material, sx, sy, sz, x, y, z) {
  const m = new THREE.Mesh(geo.box, material);
  m.scale.set(sx, sy, sz);
  m.position.set(x, y, z);
  return m;
}

/** A rider on a broom. Returns handles the Rider entity animates. */
export function createRider({ team, role, variant = 0 }) {
  const T = CONFIG.teams[team];
  const kit = toon(T.color);
  const kitShade = toon(T.shade);
  const kitLight = toon(T.light);
  const skin = toon(P.skin[variant % P.skin.length]);
  const hair = toon(P.hair[(variant * 3 + 1) % P.hair.length]);
  const pants = toon(P.pants);
  const dark = toon(P.ink);

  const root = new THREE.Group();
  const body = new THREE.Group(); // receives trick / stun rotations
  root.add(body);
  root.scale.setScalar(CONFIG.graphics.riderScale);

  // Broom
  const handle = new THREE.Mesh(geo.handle, toon(P.wood));
  handle.position.set(0, -0.05, 0.35);
  const bristles = new THREE.Mesh(geo.bristles, toon(P.bristle));
  bristles.position.set(0, -0.05, -1.3);
  body.add(handle, bristles, box(kitShade, 0.2, 0.2, 0.12, 0, -0.05, -0.82));

  // Legs astride the handle
  for (const side of [-1, 1]) {
    body.add(
      box(pants, 0.17, 0.17, 0.46, side * 0.14, 0.02, 0.12),
      box(pants, 0.15, 0.42, 0.15, side * 0.16, -0.2, 0.34),
      box(dark, 0.17, 0.1, 0.25, side * 0.16, -0.43, 0.4),
    );
  }

  // Upper body leans into the flight
  const torso = new THREE.Group();
  torso.position.set(0, 0.1, 0);
  torso.rotation.x = 0.45;
  body.add(torso);
  torso.add(box(kit, 0.48, 0.58, 0.3, 0, 0.3, 0), box(kitLight, 0.5, 0.1, 0.32, 0, 0.36, 0));

  const head = new THREE.Group();
  head.position.set(0, 0.8, 0.02);
  torso.add(head);
  head.add(box(skin, 0.36, 0.36, 0.36, 0, 0, 0));
  head.add(box(dark, 0.06, 0.07, 0.02, 0.08, 0.02, 0.185), box(dark, 0.06, 0.07, 0.02, -0.08, 0.02, 0.185));

  for (const side of [-1, 1]) {
    const arm = box(kitShade, 0.14, 0.14, 0.52, side * 0.3, 0.44, 0.24);
    arm.rotation.x = 0.35;
    torso.add(arm);
  }

  // Role gear makes each role readable from a distance.
  const gloveColor = role === 'warden' ? toon(P.accent) : skin;
  const gloveSize = role === 'warden' ? 0.24 : 0.14;
  torso.add(
    box(gloveColor, gloveSize, gloveSize, gloveSize, 0.3, 0.33, 0.5),
    box(gloveColor, gloveSize, gloveSize, gloveSize, -0.3, 0.33, 0.5),
  );
  if (role === 'warden') {
    head.add(box(kitShade, 0.4, 0.14, 0.4, 0, 0.2, 0), box(kitShade, 0.4, 0.22, 0.08, 0, 0.08, -0.18));
  } else if (role === 'tracker') {
    head.add(box(hair, 0.38, 0.12, 0.38, 0, 0.18, -0.01), box(hair, 0.38, 0.26, 0.1, 0, 0.06, -0.15));
    head.add(box(dark, 0.4, 0.08, 0.05, 0, 0.04, 0.19), box(toon(P.glint), 0.1, 0.07, 0.03, 0.08, 0.04, 0.21));
    head.add(box(toon(P.glint), 0.1, 0.07, 0.03, -0.08, 0.04, 0.21));
  } else {
    head.add(box(hair, 0.38, 0.12, 0.38, 0, 0.18, -0.01), box(hair, 0.38, 0.26, 0.1, 0, 0.06, -0.15));
    if (role === 'striker') head.add(box(kitLight, 0.39, 0.06, 0.39, 0, 0.1, 0));
  }

  let bat = null;
  if (role === 'swatter') {
    bat = new THREE.Group();
    bat.position.set(-0.3, 0.36, 0.5);
    bat.add(new THREE.Mesh(geo.bat, toon(P.woodDark)));
    bat.rotation.set(-0.3, 0, -1.1);
    torso.add(bat);
  }

  const cape = new THREE.Group();
  cape.position.set(0, 0.56, -0.16);
  cape.add(new THREE.Mesh(geo.cape, toon(T.color, { side: THREE.DoubleSide })));
  torso.add(cape);

  return { root, body, cape, bat };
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

/** One goal hoop; `center` is the middle of the ring, the post stands on the ground. */
export function createHoop(center, teamId) {
  const { hoopRadius, hoopTube } = CONFIG.pitch;
  const group = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.TorusGeometry(hoopRadius + hoopTube, hoopTube, 5, 22), toon(P.hoop));
  ring.rotation.y = Math.PI / 2;
  ring.position.copy(center);
  const postHeight = center.y - hoopRadius - hoopTube;
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.3, postHeight, 6), toon(CONFIG.teams[teamId].color));
  post.position.set(center.x, postHeight / 2, center.z);
  const base = box(toon(P.stand), 1.3, 0.5, 1.3, center.x, 0.25, center.z);
  group.add(ring, post, base);
  return group;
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

export function placeShadow(shadow, pos) {
  const s = shadow.userData.size * Math.max(0.35, 1 - pos.y / 70);
  shadow.position.set(pos.x, 0.06, pos.z);
  shadow.scale.set(s, 1, s);
}
