import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { PostFX } from './PostFX.js';

const G = CONFIG.graphics;
const P = CONFIG.palette;
const SH = G.shadows;
const right = new THREE.Vector3();
const up = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

/**
 * Draw order (renderOrder) of the sky (dome, stars, moon, sun) and of the flat layers of the ground, first to last;
 * everything else keeps 0 and comes after them. The ground layers lie too close together for the depth buffer to tell them apart from far
 * away, so they are painted over each other in this order instead: the grass and its lines skip the depth buffer,
 * the water, the crease lines and the blob shadows only test it (against riders and the ground under them).
 */
export const DRAW_ORDER = { sky: -9, stars: -8.6, moon: -8.3, sun: -8, ground: -7, grass: -6, lines: -5, water: -4, foam: -3, shadow: -2 };

/**
 * Owns the WebGL renderer, scene, camera and lights (the light from the sky and the sun, which the world's Daylight
 * moves and recolours through the day). The sun casts real shadows in a square round the action (`placeSun`). The
 * scene is drawn at `scale` (the graphics quality) / pixelSize pixels per CSS pixel through PostFX: smooth edges,
 * glowing lights (as the quality allows) and a colour grade. `warm()` compiles the shaders before they are needed.
 */
export class Renderer {
  constructor(container, pixelSize) {
    this.container = container;
    this.pixelSize = pixelSize;
    this.scale = 1;

    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(1);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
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
    const shadow = this.lights.sun.shadow;
    Object.assign(shadow.camera, { left: -SH.radius, right: SH.radius, top: SH.radius, bottom: -SH.radius, near: 1, far: SH.distance * 2 });
    shadow.bias = SH.bias;
    shadow.normalBias = SH.normalBias;
    this.scene.add(this.lights.hemi, this.lights.sun, this.lights.sun.target);
    this.fx = new PostFX(this.renderer, this.scene, this.camera);

    window.addEventListener('resize', () => this.resize());
    this.resize();
  }

  /** Pixels drawn per CSS pixel (the graphics quality): fewer for speed, the screen's density for sharpness. */
  setScale(scale) {
    if (scale === this.scale) return;
    this.scale = scale;
    this.resize();
  }

  /** A level of CONFIG.quality: shadows (map size, 0 = none), bloom and smooth edges (PostFX). */
  setQuality(q) {
    const sun = this.lights.sun;
    sun.castShadow = q.shadows > 0;
    if (q.shadows > 0 && sun.shadow.mapSize.x !== q.shadows) {
      sun.shadow.mapSize.set(q.shadows, q.shadows);
      sun.shadow.map?.dispose();
      sun.shadow.map = null; // made again at the new size
    }
    this.fx.setQuality(q);
    this.container.classList.toggle('is-direct', this.fx.direct);
  }

  /**
   * Compiles the shader of everything in the scene, hidden things too (the pools of effects, a goal's fireworks), for
   * the way it is drawn now, and in the background also with the sun's shadows switched (the 'auto' quality may switch
   * them, and whether PostFX draws to its buffer or straight to the screen: shaders differ for the two). A shader
   * compiled the first time something shows up stops the game for a moment, much longer on some computers (Windows
   * compiles slowly); call this after the scene or the quality changed, while nothing moves yet.
   */
  warm() {
    const sun = this.lights.sun;
    const now = this.fx.direct ? null : this.fx.sceneTarget;
    const other = this.fx.direct ? this.fx.sceneTarget : null;
    this.renderer.setRenderTarget(now);
    this.renderer.compile(this.scene, this.camera);
    // The driver finishes these on its own threads.
    this.renderer.setRenderTarget(other);
    this.renderer.compileAsync(this.scene, this.camera);
    sun.castShadow = !sun.castShadow;
    for (const target of [now, other]) {
      this.renderer.setRenderTarget(target);
      this.renderer.compileAsync(this.scene, this.camera);
    }
    sun.castShadow = !sun.castShadow;
    this.renderer.setRenderTarget(null);
  }

  /**
   * Puts the sun (or the moon) in `direction` (towards it) as seen from `center`, so its shadows cover the square of
   * graphics.shadows.radius round it. The centre snaps to the shadow map's pixels, so shadows do not shimmer.
   */
  placeSun(direction, center) {
    const sun = this.lights.sun;
    const texel = (2 * SH.radius) / sun.shadow.mapSize.x;
    right.crossVectors(UP, direction);
    if (right.lengthSq() < 1e-6) right.set(1, 0, 0); // straight overhead
    right.normalize();
    up.crossVectors(direction, right);
    const r = Math.round(center.dot(right) / texel) * texel;
    const u = Math.round(center.dot(up) / texel) * texel;
    const d = center.dot(direction);
    sun.target.position.copy(right).multiplyScalar(r).addScaledVector(up, u).addScaledVector(direction, d);
    sun.position.copy(sun.target.position).addScaledVector(direction, SH.distance);
  }

  resize() {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    const k = this.scale / Math.max(1, this.pixelSize);
    const width = Math.max(1, Math.floor(w * k));
    const height = Math.max(1, Math.floor(h * k));
    this.renderer.setSize(width, height, false);
    this.fx.setSize(width, height);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  render() {
    this.fx.render();
  }
}
