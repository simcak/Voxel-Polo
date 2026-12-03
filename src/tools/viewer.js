import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CONFIG } from '../config.js';
import { Renderer } from '../render/Renderer.js';
import { createRiderModel } from '../render/riderModel.js';
import { createScooter } from '../render/scooterModel.js';
import { createBeacon, createComet, createMissile } from '../render/models.js';
import { BASE_POSES, copyPose } from '../render/riderPoses.js';
import { poseModel } from '../render/RiderView.js';
import { kitOf } from '../rules/kits.js';

// The model viewer (npm run dev → /viewer.html): every role of two teams on its scooter, the garage's presets and
// skins, the Comet, a missile and a beacon, in noon light with shadows and glow. Edit src/config/models.js and the
// page reloads with the change. window.viewer.look([x, y, z], [tx, ty, tz]) points the camera from code.

const NOON = CONFIG.daylight.keys.find((k) => k.day);
const SUN = new THREE.Vector3(0.55, 0.75, 0.6).normalize();
const SPACING = 4.5;             // metres between two models
const GROUND = 40;               // metres: the size of the floor
const TEAMS = Object.keys(CONFIG.teams).slice(0, 2);
const ROLES = Object.keys(CONFIG.roles);
const P = CONFIG.palette;

const renderer = new Renderer(document.getElementById('stage'), 1);
const quality = CONFIG.quality.levels.at(-1);
renderer.setScale(Math.min(window.devicePixelRatio || 1, quality.maxPixelRatio));
renderer.setQuality(quality);
const { scene, camera, lights } = renderer;
scene.fog = null;
scene.background = new THREE.Color(P.skyHorizon);
lights.hemi.color.set(P.hemiSky);
lights.hemi.groundColor.set(P.hemiGround);
lights.hemi.intensity = NOON.hemi;
lights.sun.intensity = NOON.lightIntensity;
renderer.placeSun(SUN, new THREE.Vector3());

const floor = new THREE.Mesh(new THREE.PlaneGeometry(GROUND, GROUND).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: P.pitch }));
floor.receiveShadow = true;
scene.add(floor);

const scooters = [];
const lift = CONFIG.graphics.riderScale;          // the models stand this high: their scooters hover over the floor
const place = (object, x, z) => {
  object.position.set(x, lift, z);
  scene.add(object);
};

// Row by team: every role on its scooter, posed as in flight.
TEAMS.forEach((team, row) => ROLES.forEach((role, i) => {
  const model = createRiderModel({ team, role, number: i + 1, variant: i + row * 3 });
  poseModel(model, copyPose({}, BASE_POSES.ride));
  place(model.root, (i - (ROLES.length - 1) / 2) * SPACING, -row * SPACING);
  scooters.push(model.scooter);
}));

// The garage: each role's preset of parts, and the skins.
const presets = Object.entries(CONFIG.garage.presets);
const skins = Object.values(CONFIG.scooter.skins);
[...presets.map(([role, loadout]) => [kitOf(TEAMS[0], role), loadout]), ...skins.map((skin) => [skin, null])].forEach(([kit, loadout], i, all) => {
  const scooter = createScooter(kit, TEAMS[0], true, loadout);
  scooter.group.scale.setScalar(CONFIG.graphics.riderScale);
  place(scooter.group, (i - (all.length - 1) / 2) * SPACING, SPACING * 1.2);
  scooters.push(scooter);
});

// The balls.
const balls = [createComet(), createMissile(TEAMS[0]), createBeacon().group];
balls.forEach((ball, i) => place(ball, (ROLES.length / 2 + 0.8) * SPACING, (i - 1) * SPACING * 0.8));
balls[2].scale.setScalar(0.4);

camera.position.set(4, 4, 9);
const controls = new OrbitControls(camera, renderer.canvas);
controls.target.set(0, 1, 0);
controls.enableDamping = true;
window.viewer = {
  look(from, to) {
    camera.position.set(...from);
    controls.target.set(...to);
    controls.update();
  },
};

const J = CONFIG.scooter.jets;
const clock = new THREE.Clock();
renderer.renderer.setAnimationLoop(() => {
  const time = clock.getElapsedTime();
  for (const { rear, lift: up } of scooters) {
    rear.scale.z = J.length[1];
    up.scale.y = J.liftLength[1];
    for (const flame of [...rear.children, ...up.children]) flame.rotation.z = time * J.spin;
  }
  balls[0].rotation.y = time * 0.5;
  controls.update();
  renderer.render();
});
