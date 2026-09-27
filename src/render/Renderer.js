import * as THREE from 'three';
import { CONFIG } from '../config.js';

const G = CONFIG.graphics;
const P = CONFIG.palette;

export const SUN_DIRECTION = new THREE.Vector3(-0.45, 0.8, 0.4).normalize();

/**
 * Draw order (renderOrder) of the sky and of the flat layers of the ground, first to last; everything else keeps 0
 * and comes after them. The ground layers lie too close together for the depth buffer to tell them apart from far
 * away, so they are painted over each other in this order instead: the grass and its lines skip the depth buffer,
 * the water, the crease lines and the blob shadows only test it (against riders and the ground under them).
 */
export const DRAW_ORDER = { sky: -9, sun: -8, ground: -7, grass: -6, lines: -5, water: -4, foam: -3, shadow: -2 };

/**
 * Owns the WebGL renderer, scene, camera and lights.
 * The scene is drawn at 1/pixelSize resolution and scaled up without smoothing,
 * which is what gives the 3D world its pixel-art look.
 */
export class Renderer {
  constructor(container, pixelSize) {
    this.container = container;
    this.pixelSize = pixelSize;

    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(1);
    this.canvas = this.renderer.domElement;
    this.canvas.className = 'stage__canvas';
    this.canvas.tabIndex = 0;
    container.appendChild(this.canvas);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(P.skyHorizon);
    this.scene.fog = new THREE.Fog(P.fog, G.fogNear, G.fogFar);

    this.camera = new THREE.PerspectiveCamera(G.fov, 1, G.near, G.far);
    this.scene.add(this.camera); // camera children (speed lines) must be in the scene graph

    this.scene.add(new THREE.HemisphereLight(P.hemiSky, P.hemiGround, 1.5));
    const sun = new THREE.DirectionalLight(P.sun, 1.9);
    sun.position.copy(SUN_DIRECTION).multiplyScalar(100);
    this.scene.add(sun);

    window.addEventListener('resize', () => this.resize());
    this.resize();
  }

  setPixelSize(size) {
    this.pixelSize = size;
    this.resize();
  }

  resize() {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    const ps = Math.max(1, this.pixelSize);
    this.renderer.setSize(Math.max(1, Math.floor(w / ps)), Math.max(1, Math.floor(h / ps)), false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }
}
