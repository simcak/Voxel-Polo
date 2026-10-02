import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { toon, pixelTexture } from './materials.js';
import { mergeGeometries, paint } from '../world/geometry.js';
import { createScooter } from './scooterModel.js';

// Articulated voxel rider on a jet scooter. Faces +Z, origin = the seat, one unit = one metre.
// Joints are plain Groups; RiderView poses them (see riderPoses.js). The boxes of one joint are merged into one mesh.

const P = CONFIG.palette;
const geo = {
  cape: new THREE.PlaneGeometry(0.46, 0.66).translate(0, -0.33, 0),
  number: new THREE.PlaneGeometry(0.3, 0.3),
};
const solid = () => toon('#ffffff', { vertexColors: true });

/** Collects coloured boxes per joint and merges each joint's boxes into one mesh. */
class Boxes {
  constructor() {
    this.parts = new Map(); // joint → [geometry]
  }

  add(joint, color, sx, sy, sz, x = 0, y = 0, z = 0) {
    if (!this.parts.has(joint)) this.parts.set(joint, []);
    this.parts.get(joint).push(paint(new THREE.BoxGeometry(sx, sy, sz).translate(x, y, z), color));
  }

  build() {
    for (const [joint, list] of this.parts) joint.add(new THREE.Mesh(mergeGeometries(list), solid()));
  }
}

/** A joint with a box hanging down from it; `end` is where the next joint attaches. */
function limb(boxes, parent, color, width, length, depth, x, y, z) {
  const pivot = new THREE.Group();
  pivot.position.set(x, y, z);
  boxes.add(pivot, color, width, length, depth, 0, -length / 2, 0);
  const end = new THREE.Group();
  end.position.y = -length;
  pivot.add(end);
  parent.add(pivot);
  return { pivot, end, length };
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

/** The kit a rider wears: wardens have their own colours, like goalies in football. */
export function kitOf(team, role) {
  const T = CONFIG.teams[team];
  return role === 'warden' ? T.wardenKit : T;
}

/**
 * Builds one rider on his scooter. `number` is the jersey number, `variant` picks skin and hair, `scooterSkin` (a kit
 * of CONFIG.scooter.skins) paints the scooter instead of the team kit.
 * Returns the root plus every joint the animator moves and the scooter's moving parts.
 */
export function createRiderModel({ team, role, number, variant = 0, scooterSkin = null }) {
  const kitColors = kitOf(team, role);
  const R = CONFIG.roles[role];
  const kit = kitColors.color;
  const kitShade = kitColors.shade;
  const kitLight = kitColors.light;
  const skin = P.skin[variant % P.skin.length];
  const hair = P.hair[(variant * 3 + 1) % P.hair.length];
  const boxes = new Boxes();

  const root = new THREE.Group();
  root.scale.setScalar(CONFIG.graphics.riderScale);
  const body = new THREE.Group(); // tricks, stun tumble, drift swing
  root.add(body);
  const scooter = createScooter(scooterSkin ?? kitColors, team, !!R.missiles);
  body.add(scooter.group);
  const figure = new THREE.Group();
  body.add(figure);

  // Legs
  const hips = new THREE.Group();
  hips.position.y = 0.08;
  figure.add(hips);
  const legs = {};
  for (const [name, side] of [['L', 1], ['R', -1]]) {
    const thigh = limb(boxes, hips, P.pants, 0.17, 0.42, 0.18, side * 0.13, 0, 0);
    const shin = limb(boxes, thigh.end, P.pants, 0.15, 0.38, 0.16, 0, 0, 0);
    boxes.add(shin.pivot, P.boots, 0.17, 0.12, 0.27, 0, -shin.length, 0.05);
    legs[name] = { hip: thigh.pivot, knee: shin.pivot };
  }

  // Torso
  const spine = new THREE.Group();
  spine.position.y = 0.12;
  figure.add(spine);
  boxes.add(spine, kit, 0.46, 0.5, 0.28, 0, 0.3, 0);
  boxes.add(spine, kitLight, 0.47, 0.08, 0.29, 0, 0.42, 0);   // chest stripe
  boxes.add(spine, P.ink, 0.47, 0.07, 0.29, 0, 0.06, 0);      // belt
  const numberPlate = new THREE.Mesh(geo.number, toon('#ffffff', { map: numberTexture(number, kitShade, kitLight) }));
  numberPlate.position.set(0, 0.3, -0.145);
  numberPlate.rotation.y = Math.PI;
  spine.add(numberPlate);
  if (role === 'warden') boxes.add(spine, kitShade, 0.62, 0.12, 0.34, 0, 0.52, 0); // shoulder pads

  // Head. Parts that cover others (band, cap, helmet) are at least 1 cm bigger on every side they wrap,
  // so no two faces of different colours share a plane (that would flicker).
  const head = new THREE.Group();
  head.position.y = 0.6;
  spine.add(head);
  boxes.add(head, skin, 0.34, 0.34, 0.34, 0, 0.19, 0);
  boxes.add(head, P.ink, 0.06, 0.07, 0.02, 0.08, 0.21, 0.175);
  boxes.add(head, P.ink, 0.06, 0.07, 0.02, -0.08, 0.21, 0.175);
  boxes.add(head, skin, 0.06, 0.06, 0.04, 0, 0.14, 0.18);                            // nose
  if (role === 'warden') {
    boxes.add(head, kitShade, 0.38, 0.14, 0.38, 0, 0.38, 0);
    boxes.add(head, kitShade, 0.38, 0.26, 0.08, 0, 0.26, -0.17);
    for (const y of [0.13, 0.21]) boxes.add(head, P.ink, 0.3, 0.025, 0.02, 0, y, 0.2); // face guard
  } else {
    boxes.add(head, hair, 0.37, 0.12, 0.37, 0, 0.38, -0.01);
    boxes.add(head, hair, 0.37, 0.24, 0.1, 0, 0.26, -0.145);
    if (role === 'striker') boxes.add(head, kitLight, 0.39, 0.06, 0.39, 0, 0.3, -0.01);
    if (R.missiles) {
      boxes.add(head, kitShade, 0.39, 0.09, 0.39, 0, 0.405, -0.01);                  // cap…
      boxes.add(head, kitShade, 0.3, 0.03, 0.14, 0, 0.36, 0.22);                     // …and its peak
    }
  }

  // Arms. Wardens catch the Comet: big gloves; gunners wear driving gloves in their light kit colour.
  const arms = {};
  const glove = role === 'warden' ? P.accent : R.missiles ? kitLight : skin;
  const gloveSize = role === 'warden' ? 0.2 : R.missiles ? 0.15 : 0.12;
  for (const [name, side] of [['L', 1], ['R', -1]]) {
    const upper = limb(boxes, spine, kitShade, 0.13, 0.27, 0.13, side * 0.3, 0.5, 0);
    const fore = limb(boxes, upper.end, R.missiles ? kitLight : kit, 0.12, 0.25, 0.12, 0, 0, 0);
    boxes.add(fore.pivot, glove, gloveSize, gloveSize, gloveSize, 0, -fore.length - 0.04 - gloveSize / 2, 0);
    arms[name] = { shoulder: upper.pivot, elbow: fore.pivot };
  }

  const cape = new THREE.Group();
  cape.position.set(0, 0.52, -0.15);
  cape.add(new THREE.Mesh(geo.cape, toon(kitColors.color, { side: THREE.DoubleSide })));
  spine.add(cape);

  boxes.build();
  return { root, body, scooter, figure, hips, spine, head, legs, arms, cape };
}
