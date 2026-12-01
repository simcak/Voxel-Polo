import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { DEG } from '../core/math.js';
import { createRiderModel } from './riderModel.js';
import { BASE_POSES, copyPose } from './riderPoses.js';
import { poseModel } from './RiderView.js';

const PV = CONFIG.garage.preview;
const P = CONFIG.palette;
const FOV = 35;                  // degrees: a narrow lens, little distortion on a small picture
const NEAR = 0.1;
const FAR = 50;
const SUN = [3, 5, 4];           // where the light of the preview comes from (model space)

/**
 * The garage's turning scooter: a rider of your team and role on a scooter in your skin and parts, drawn by its own
 * small WebGL renderer on a canvas in `container`. Created when the garage opens, freed when it closes (a lost WebGL
 * context cannot be had again, so each opening gets a new canvas).
 */
export class ScooterPreview {
  constructor(container) {
    this.container = container;
    this.renderer = null;
    this.model = null;
    this.angle = 0;
  }

  /** Shows a rider of { team, role, skin, loadout }. */
  show({ team, role, skin, loadout }) {
    if (!this.renderer) this.start();
    if (this.model) this.scene.remove(this.model.root);
    this.model = createRiderModel({ team, role, number: 1, scooterSkin: skin, loadout });
    poseModel(this.model, copyPose({}, BASE_POSES.ride));
    this.scene.add(this.model.root);
    this.draw();
  }

  start() {
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'garage__canvas';
    this.container.replaceChildren(this.canvas);
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, alpha: true, antialias: false });
    this.renderer.setPixelRatio(PV.pixelRatio);
    this.scene = new THREE.Scene();
    const sun = new THREE.DirectionalLight(P.sun);
    sun.position.set(...SUN);
    this.scene.add(new THREE.HemisphereLight(P.hemiSky, P.hemiGround), sun);
    this.camera = new THREE.PerspectiveCamera(FOV, 1, NEAR, FAR);
    const s = CONFIG.graphics.riderScale;
    this.camera.position.set(0, PV.height * s, PV.distance * s);
    this.camera.lookAt(0, 0, 0);
  }

  /** Every frame while the garage is open: the scooter turns. */
  update(dt) {
    if (!this.model) return;
    this.angle += PV.spin * DEG * dt;
    this.draw();
  }

  draw() {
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
  }
}
