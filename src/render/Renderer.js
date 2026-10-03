import * as THREE from 'three';
import { CONFIG } from '../config.js';

const G = CONFIG.graphics;
const P = CONFIG.palette;

/**
 * Draw order (renderOrder) of the sky (dome, stars, moon, sun) and of the flat layers of the ground, first to last;
 * everything else keeps 0 and comes after them. The ground layers lie too close together for the depth buffer to tell them apart from far
 * away, so they are painted over each other in this order instead: the grass and its lines skip the depth buffer,
 * the water, the crease lines and the blob shadows only test it (against riders and the ground under them).
 */
export const DRAW_ORDER = { sky: -9, stars: -8.6, moon: -8.3, sun: -8, ground: -7, grass: -6, lines: -5, water: -4, foam: -3, shadow: -2 };

/**
 * Owns the WebGL renderer, scene, camera and lights (the light from the sky and the sun, which the world's Daylight
 * moves and recolours through the day). The scene is drawn at `scale` (the graphics quality) / pixelSize pixels per
 * CSS pixel and scaled to the screen without smoothing, which is what gives the 3D world its pixel-art look.
 */
export class Renderer {
  constructor(container, pixelSize) {
    this.container = container;
    this.pixelSize = pixelSize;
    this.scale = 1;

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

    this.lights = {
      hemi: new THREE.HemisphereLight(P.hemiSky, P.hemiGround),
      sun: new THREE.DirectionalLight(P.sun),
    };
    this.scene.add(this.lights.hemi, this.lights.sun);

    window.addEventListener('resize', () => this.resize());
    this.resize();
  }

  /** Pixels drawn per CSS pixel (the graphics quality): fewer for speed, the screen's density for sharpness. */
  setScale(scale) {
    if (scale === this.scale) return;
    this.scale = scale;
    this.resize();
  }

  resize() {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    const k = this.scale / Math.max(1, this.pixelSize);
    this.renderer.setSize(Math.max(1, Math.floor(w * k)), Math.max(1, Math.floor(h * k)), false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }
}
