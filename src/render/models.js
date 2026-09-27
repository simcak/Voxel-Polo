import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { toon, unlit, pixelTexture } from './materials.js';
import { DRAW_ORDER } from './Renderer.js';

// Mesh factories for balls and shadows (riders live in riderModel.js, targets in world/Hoops.js).
// Every model faces +Z; one unit is one metre.

const P = CONFIG.palette;
const geo = {
  shadow: new THREE.CircleGeometry(1, 10).rotateX(-Math.PI / 2),
};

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

/** The Glint: a little light purple cube that tumbles between two fluttering wings. */
export function createGlint() {
  const size = CONFIG.balls.glint.look.size;
  const group = new THREE.Group();
  const cube = new THREE.Mesh(new THREE.BoxGeometry(size, size, size), toon(P.glint));
  group.add(cube);
  const wingGeo = new THREE.PlaneGeometry(0.42, 0.2).rotateX(-Math.PI / 2).translate(0.21, 0, 0);
  const wingMat = unlit(P.glintWing, { side: THREE.DoubleSide, transparent: true, opacity: 0.9 });
  const wings = [];
  for (const side of [-1, 1]) {
    const w = new THREE.Mesh(wingGeo, wingMat);
    w.scale.x = side;
    w.position.x = (side * size) / 2;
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
  return { group, cube, wings, sparkle };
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
