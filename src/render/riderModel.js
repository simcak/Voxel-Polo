import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { toon, pixelTexture } from './materials.js';

// Articulated voxel rider. Faces +Z, origin = the seat on the broom, one unit = one metre.
// Joints are plain Groups; RiderView poses them (see riderPoses.js).

const P = CONFIG.palette;
const BOX = new THREE.BoxGeometry(1, 1, 1);
const geo = {
  handle: new THREE.CylinderGeometry(0.055, 0.07, 2.4, 6).rotateX(Math.PI / 2),
  bristles: new THREE.ConeGeometry(0.3, 0.95, 7).rotateX(Math.PI / 2),
  cape: new THREE.PlaneGeometry(0.46, 0.66).translate(0, -0.33, 0),
  number: new THREE.PlaneGeometry(0.3, 0.3),
};

function box(material, sx, sy, sz, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(BOX, material);
  m.scale.set(sx, sy, sz);
  m.position.set(x, y, z);
  return m;
}

/** A joint with a box hanging down from it; `end` is where the next joint attaches. */
function limb(parent, material, width, length, depth, x, y, z) {
  const pivot = new THREE.Group();
  pivot.position.set(x, y, z);
  pivot.add(box(material, width, length, depth, 0, -length / 2, 0));
  const end = new THREE.Group();
  end.position.y = -length;
  pivot.add(end);
  parent.add(pivot);
  return { pivot, end };
}

// 3×5 pixel digits for jersey numbers.
const DIGITS = ['111101101101111', '010110010010111', '111001111100111', '111001111001111', '101101111001001', '111100111001111', '111100111101111', '111001001001001', '111101111101111', '111101111001111'];
const numberTextures = new Map();
function numberTexture(number, ink, paper) {
  const key = `${number}|${ink}|${paper}`;
  if (!numberTextures.has(key)) {
    numberTextures.set(key, pixelTexture(8, 8, (ctx) => {
      ctx.fillStyle = paper;
      ctx.fillRect(0, 0, 8, 8);
      ctx.fillStyle = ink;
      const d = DIGITS[number % 10];
      for (let i = 0; i < 15; i++) if (d[i] === '1') ctx.fillRect(2 + (i % 3), 1 + Math.floor(i / 3), 1, 1);
    }));
  }
  return numberTextures.get(key);
}

export function createBroom() {
  const broom = new THREE.Group();
  const handle = new THREE.Mesh(geo.handle, toon(P.wood));
  handle.position.set(0, -0.05, 0.35);
  const bristles = new THREE.Mesh(geo.bristles, toon(P.bristle));
  bristles.position.set(0, -0.05, -1.3);
  broom.add(handle, bristles, box(toon(P.woodDark), 0.2, 0.2, 0.12, 0, -0.05, -0.82));
  for (const side of [-1, 1]) broom.add(box(toon(P.woodDark), 0.16, 0.05, 0.08, side * 0.12, -0.12, 0.38)); // foot pegs
  return broom;
}

/**
 * Builds one rider. `number` is the jersey number, `variant` picks skin and hair.
 * Returns the root plus every joint the animator moves.
 */
export function createRiderModel({ team, role, number, variant = 0 }) {
  const T = CONFIG.teams[team];
  const kitColors = role === 'warden' ? T.wardenKit : T;
  const kit = toon(kitColors.color);
  const kitShade = toon(kitColors.shade);
  const kitLight = toon(kitColors.light);
  const skin = toon(P.skin[variant % P.skin.length]);
  const hair = toon(P.hair[(variant * 3 + 1) % P.hair.length]);
  const pants = toon(P.pants);
  const boots = toon(P.boots);
  const ink = toon(P.ink);

  const root = new THREE.Group();
  root.scale.setScalar(CONFIG.graphics.riderScale);
  const body = new THREE.Group(); // tricks, stun tumble, drift swing
  root.add(body);
  const broom = createBroom();
  body.add(broom);
  const figure = new THREE.Group();
  body.add(figure);

  // Legs
  const hips = new THREE.Group();
  hips.position.y = 0.08;
  figure.add(hips);
  const legs = {};
  for (const [name, side] of [['L', 1], ['R', -1]]) {
    const thigh = limb(hips, pants, 0.17, 0.42, 0.18, side * 0.13, 0, 0);
    const shin = limb(thigh.end, pants, 0.15, 0.38, 0.16, 0, 0, 0);
    shin.end.add(box(boots, 0.17, 0.12, 0.27, 0, 0, 0.05));
    legs[name] = { hip: thigh.pivot, knee: shin.pivot };
  }

  // Torso
  const spine = new THREE.Group();
  spine.position.y = 0.12;
  figure.add(spine);
  spine.add(
    box(kit, 0.46, 0.5, 0.28, 0, 0.3, 0),
    box(kitLight, 0.47, 0.08, 0.29, 0, 0.42, 0),       // chest stripe
    box(ink, 0.47, 0.07, 0.29, 0, 0.06, 0),            // belt
  );
  const numberPlate = new THREE.Mesh(geo.number, toon('#ffffff', { map: numberTexture(number, kitColors.shade, kitColors.light) }));
  numberPlate.position.set(0, 0.3, -0.145);
  numberPlate.rotation.y = Math.PI;
  spine.add(numberPlate);
  if (role === 'warden') spine.add(box(kitShade, 0.62, 0.12, 0.34, 0, 0.52, 0)); // shoulder pads

  // Head. Parts that cover others (band, cap, hat) are at least 1 cm bigger on every side they wrap,
  // so no two faces of different colours share a plane (that would flicker).
  const head = new THREE.Group();
  head.position.y = 0.6;
  spine.add(head);
  head.add(box(skin, 0.34, 0.34, 0.34, 0, 0.19, 0));
  head.add(box(ink, 0.06, 0.07, 0.02, 0.08, 0.21, 0.175), box(ink, 0.06, 0.07, 0.02, -0.08, 0.21, 0.175));
  head.add(box(skin, 0.06, 0.06, 0.04, 0, 0.14, 0.18));                           // nose
  if (role === 'warden') {
    head.add(box(kitShade, 0.38, 0.14, 0.38, 0, 0.38, 0), box(kitShade, 0.38, 0.26, 0.08, 0, 0.26, -0.17));
    for (const y of [0.13, 0.21]) head.add(box(ink, 0.3, 0.025, 0.02, 0, y, 0.2)); // face guard
  } else if (role === 'tracker') {
    head.add(box(hair, 0.36, 0.1, 0.36, 0, 0.38, 0), box(kitShade, 0.38, 0.15, 0.38, 0, 0.365, 0));
    head.add(box(kitShade, 0.06, 0.2, 0.16, 0.19, 0.2, -0.03), box(kitShade, 0.06, 0.2, 0.16, -0.19, 0.2, -0.03)); // ear flaps
    head.add(box(ink, 0.38, 0.08, 0.05, 0, 0.23, 0.18));
    head.add(box(toon(P.glint), 0.1, 0.07, 0.03, 0.08, 0.23, 0.205), box(toon(P.glint), 0.1, 0.07, 0.03, -0.08, 0.23, 0.205));
  } else {
    head.add(box(hair, 0.37, 0.12, 0.37, 0, 0.38, -0.01), box(hair, 0.37, 0.24, 0.1, 0, 0.26, -0.145));
    if (role === 'striker') head.add(box(kitLight, 0.39, 0.06, 0.39, 0, 0.3, -0.01));
    if (role === 'swatter') head.add(box(kitShade, 0.39, 0.09, 0.39, 0, 0.405, -0.01), box(kitShade, 0.3, 0.03, 0.14, 0, 0.36, 0.22)); // cap
  }

  // Arms
  const arms = {};
  // Wardens catch the Comet and swatters catch Stingers: both wear big gloves.
  const glove = role === 'warden' ? toon(P.accent) : role === 'swatter' ? kitLight : skin;
  const gloveSize = role === 'warden' || role === 'swatter' ? 0.2 : 0.12;
  for (const [name, side] of [['L', 1], ['R', -1]]) {
    const upper = limb(spine, kitShade, 0.13, 0.27, 0.13, side * 0.3, 0.5, 0);
    const fore = limb(upper.end, role === 'swatter' ? kitLight : kit, 0.12, 0.25, 0.12, 0, 0, 0);
    const hand = new THREE.Group();
    hand.position.y = -0.04;
    hand.add(box(glove, gloveSize, gloveSize, gloveSize, 0, -gloveSize / 2, 0));
    fore.end.add(hand);
    arms[name] = { shoulder: upper.pivot, elbow: fore.pivot, hand };
  }

  const cape = new THREE.Group();
  cape.position.set(0, 0.52, -0.15);
  cape.add(new THREE.Mesh(geo.cape, toon(kitColors.color, { side: THREE.DoubleSide })));
  spine.add(cape);

  return { root, body, broom, figure, hips, spine, head, legs, arms, cape };
}
