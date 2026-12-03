import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { DEG } from '../core/math.js';
import { createRiderModel } from './riderModel.js';
import { BASE_POSES, copyPose } from './riderPoses.js';
import { poseModel } from './RiderView.js';
import { createScooter } from './scooterModel.js';

const PV = CONFIG.garage.preview;
const P = CONFIG.palette;
const NOON = CONFIG.daylight.keys.find((k) => k.day); // the garage is lit like the arena at noon
const FOV = 35;                  // degrees: a narrow lens, little distortion on a small picture
const NEAR = 0.1;
const FAR = 50;
const SUN = [3, 5, 4];           // where the light of the preview comes from (model space)
const target = new THREE.Vector3(...PV.target);

/** The same light in each scene of the preview: a sky and ground fill and a sun. */
function lit(scene) {
  const sun = new THREE.DirectionalLight(P.sun, NOON.lightIntensity);
  sun.position.set(...SUN);
  scene.add(new THREE.HemisphereLight(P.hemiSky, P.hemiGround, NOON.hemi), sun);
  return scene;
}

/**
 * The garage's turning scooter: a rider of your team and role on a scooter in your skin and parts, drawn by its own
 * small WebGL renderer on a canvas in `container`. It also paints the pictures of the garage's tiles (`thumbnail`)
 * with the same renderer, so the garage needs one WebGL context. Created when the garage opens, freed when it closes
 * (a lost WebGL context cannot be had again, so each opening gets a new canvas).
 */
export class ScooterPreview {
  constructor(container) {
    this.container = container;
    this.renderer = null;
    this.model = null;
    this.angle = 0;
    this.models = new Map();   // key → rider model: hovering tiles back and forth builds each look once
    this.thumbs = new Map();   // key → picture of a tile
  }

  /** Shows a rider of { team, role, skin, loadout }. */
  show({ team, role, skin, loadout }) {
    if (!this.renderer) this.start();
    const key = JSON.stringify([team, role, skin, loadout]);
    if (!this.models.has(key)) {
      const model = createRiderModel({ team, role, number: 1, scooterSkin: skin, loadout });
      poseModel(model, copyPose({}, BASE_POSES.ride));
      this.models.set(key, model);
    }
    if (this.model) this.scene.remove(this.model.root);
    this.model = this.models.get(key);
    this.scene.add(this.model.root);
    this.draw();
  }

  start() {
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'garage__canvas';
    this.container.replaceChildren(this.canvas);
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, alpha: true, antialias: false });
    this.renderer.setPixelRatio(PV.pixelRatio);
    this.scene = lit(new THREE.Scene());
    this.camera = new THREE.PerspectiveCamera(FOV, 1, NEAR, FAR);
    const s = CONFIG.graphics.riderScale;
    this.camera.position.set(0, PV.height * s, PV.distance * s);
    this.camera.lookAt(0, 0, 0);
    this.thumbScene = lit(new THREE.Scene());
    this.thumbCamera = new THREE.PerspectiveCamera(FOV, PV.thumb[0] / PV.thumb[1], NEAR, FAR);
  }

  /**
   * A picture of a scooter alone, { kit, team, loadout }, seen from `view` (garage.preview.views), on a canvas of
   * garage.preview.thumb pixels. It is drawn into a corner of the preview's canvas and copied out in the same task,
   * then the preview is drawn again over it: nothing flickers and the colours are the preview's.
   */
  thumbnail({ kit, team, loadout }, view) {
    if (!this.renderer) this.start();
    const key = JSON.stringify([kit, team, loadout, view]);
    if (this.thumbs.has(key)) return this.thumbs.get(key);
    const [w, h] = PV.thumb;
    const r = this.renderer;
    const ratio = r.getPixelRatio();
    const size = r.getSize(new THREE.Vector2());
    if (size.x * ratio < w || size.y * ratio < h) r.setSize(Math.max(size.x, w / ratio), Math.max(size.y, h / ratio), false);
    const scooter = createScooter(kit, team, false, loadout).group;
    this.thumbScene.add(scooter);
    const cam = this.thumbCamera;
    const pitch = view.pitch * DEG;
    cam.position.set(Math.sin(view.yaw * DEG) * Math.cos(pitch), Math.sin(pitch), Math.cos(view.yaw * DEG) * Math.cos(pitch))
      .multiplyScalar(view.distance).add(target);
    cam.lookAt(target);
    r.setScissorTest(true);
    r.setScissor(0, 0, w / ratio, h / ratio);
    r.setViewport(0, 0, w / ratio, h / ratio);
    r.render(this.thumbScene, cam);
    const picture = document.createElement('canvas');
    picture.width = w;
    picture.height = h;
    picture.getContext('2d').drawImage(this.canvas, 0, this.canvas.height - h, w, h, 0, 0, w, h); // GL rows start at the bottom
    r.setScissorTest(false);
    r.getSize(size);
    r.setViewport(0, 0, size.x, size.y);
    this.thumbScene.remove(scooter);
    this.thumbs.set(key, picture);
    this.draw();
    return picture;
  }

  /** Every frame while the garage is open: the scooter turns. */
  update(dt) {
    if (!this.model) return;
    this.angle += PV.spin * DEG * dt;
    this.draw();
  }

  draw() {
    if (!this.model) return;
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    if (!w || !h) return;
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
    }
    this.model.root.rotation.y = this.angle;
    this.renderer.render(this.scene, this.camera);
  }

  /** Frees the WebGL context (the garage closed). */
  stop() {
    if (!this.renderer) return;
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.canvas.remove();
    this.renderer = null;
    this.model = null;
    this.models.clear();
    this.thumbs.clear();
  }
}
