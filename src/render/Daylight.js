import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { DEG, TAU, seededRandom, smoothstep } from '../core/math.js';
import { unlit } from './materials.js';
import { DRAW_ORDER } from './Renderer.js';

const D = CONFIG.daylight;
const P = CONFIG.palette;
const SKY_RADIUS = 1300;         // the sky dome (it follows the camera)
const SKY_SEGMENTS = [24, 14];
const SKY_CURVE = 0.55;          // how fast the horizon colour gives way to the top colour going up
const DISC_SEGMENTS = 10;
const COLORS = ['skyTop', 'skyHorizon', 'fog', 'clouds', 'hemiSky', 'hemiGround', 'light'];
const NUMBERS = ['hemi', 'lightIntensity', 'stars', 'night'];
const dir = new THREE.Vector3();
const opposite = new THREE.Vector3();
const tmp = new THREE.Color();

/** How high the sun stands at `time` of the day (-1 straight down … 1 straight up). */
const sunHeight = (time) => Math.sin((time - 0.25) * TAU) * Math.cos(D.path.tilt * DEG);

/**
 * The colours of the sky at `time` (0..1) as CSS: { top, horizon }, blended from CONFIG.daylight.keys like the sky over
 * an arena (with the palette's day sky). For the pictures of the times of day in the settings.
 */
export function skyAt(time) {
  const keys = D.keys.map((k) => (k.day ? { skyTop: P.skyTop, skyHorizon: P.skyHorizon, ...k } : k)).sort((a, b) => a.sun - b.sun);
  const height = sunHeight(time);
  let b = keys.findIndex((k) => k.sun >= height);
  if (b < 0) b = keys.length - 1;
  const a = Math.max(0, b - 1);
  const k = keys[b].sun > keys[a].sun ? Math.min(1, Math.max(0, (height - keys[a].sun) / (keys[b].sun - keys[a].sun))) : 1;
  const mix = (name) => tmp.set(keys[a][name]).lerp(new THREE.Color(keys[b][name]), k).getStyle();
  return { top: mix('skyTop'), horizon: mix('skyHorizon') };
}

/**
 * The sky over an arena at any time of day: the dome with its gradient, the sun and the moon running round on opposite
 * sides of their path, the stars turning with them, and the light, the fog and the background that go with it
 * (blended between the keys of CONFIG.daylight). Moves the renderer's sun light to the sun (by night to the moon).
 * `night` (0..1) tells the rest of the world when to switch on its lights.
 */
export class Daylight {
  constructor(world, lights, arenaSky = {}) {
    this.world = world;
    this.lights = lights;
    this.scene = world.scene;
    const sky = { top: P.skyTop, horizon: P.skyHorizon, fog: P.fog, ...arenaSky };
    const day = { skyTop: sky.top, skyHorizon: sky.horizon, fog: sky.fog, hemiSky: P.hemiSky, hemiGround: P.hemiGround, light: P.sun };
    this.keys = D.keys
      .map((k) => {
        const src = k.day ? { ...day, ...k } : k;
        return { sun: k.sun, ...Object.fromEntries(COLORS.map((c) => [c, new THREE.Color(src[c])])), ...Object.fromEntries(NUMBERS.map((n) => [n, src[n]])) };
      })
      .sort((a, b) => a.sun - b.sun);
    this.now = { ...Object.fromEntries(COLORS.map((c) => [c, new THREE.Color()])), ...Object.fromEntries(NUMBERS.map((n) => [n, 0])) };
    this.night = 0;
    this.lightDir = new THREE.Vector3(0, 1, 0); // towards the sun, or by night the moon

    // The path: up from the horizon where the sun rises, over towards the noon point, down where it sets.
    const az = D.path.azimuth * DEG;
    this.rise = new THREE.Vector3(Math.sin(az), 0, Math.cos(az));
    const across = new THREE.Vector3(-Math.cos(az), 0, Math.sin(az));
    this.noon = new THREE.Vector3(0, Math.cos(D.path.tilt * DEG), 0).addScaledVector(across, Math.sin(D.path.tilt * DEG));
    this.pole = new THREE.Vector3().crossVectors(this.rise, this.noon).normalize();

    this.buildDome();
    this.sun = this.disc(D.sun, P.sun, DRAW_ORDER.sun);
    this.moon = this.disc(D.moon, D.moon.color, DRAW_ORDER.moon);
    this.buildStars();
    world.add(this.dome, this.sun.group, this.moon.group, this.stars);
  }

  buildDome() {
    const geo = new THREE.SphereGeometry(SKY_RADIUS, ...SKY_SEGMENTS);
    const pos = geo.attributes.position;
    this.heights = Float32Array.from({ length: pos.count }, (_, i) => Math.max(0, pos.getY(i) / SKY_RADIUS) ** SKY_CURVE);
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(pos.count * 3), 3));
    this.dome = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
    this.dome.renderOrder = DRAW_ORDER.sky;
  }

  /** A disc with a soft glow round it, facing the camera (the sun or the moon). */
  disc(L, color, order) {
    const group = new THREE.Group();
    const glow = new THREE.Mesh(new THREE.CircleGeometry(L.glow, DISC_SEGMENTS), unlit(color, { fog: false, transparent: true, opacity: L.glowOpacity, depthWrite: false }));
    const disc = new THREE.Mesh(new THREE.CircleGeometry(L.size, DISC_SEGMENTS), unlit(color, { fog: false, depthWrite: false }));
    disc.position.z = 1;
    glow.renderOrder = disc.renderOrder = order; // on the meshes: a group's order would sort them ahead of the sky
    group.add(glow, disc);
    return { group, disc, glow, distance: L.distance };
  }

  buildStars() {
    const S = D.stars;
    const rnd = seededRandom(S.seed);
    const pos = new Float32Array(S.count * 3);
    for (let i = 0; i < S.count; i++) {
      // Evenly over the whole sphere: they turn with the sky, so the ones under the horizon come up later.
      const y = rnd() * 2 - 1;
      const a = rnd() * TAU;
      const r = Math.sqrt(1 - y * y);
      pos.set([Math.cos(a) * r * S.distance, y * S.distance, Math.sin(a) * r * S.distance], i * 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.stars = new THREE.Points(geo, new THREE.PointsMaterial({ color: S.color, size: S.size, sizeAttenuation: false, transparent: true, depthWrite: false, fog: false }));
    this.stars.renderOrder = DRAW_ORDER.stars;
    this.stars.frustumCulled = false;
  }

  /** Blends the keys for a sun this high (-1..1) into `now`. */
  blend(height) {
    const keys = this.keys;
    let b = keys.findIndex((k) => k.sun >= height);
    if (b < 0) b = keys.length - 1;
    const a = Math.max(0, b - 1);
    const k = keys[b].sun > keys[a].sun ? Math.min(1, Math.max(0, (height - keys[a].sun) / (keys[b].sun - keys[a].sun))) : 1;
    for (const c of COLORS) this.now[c].copy(keys[a][c]).lerp(keys[b][c], k);
    for (const n of NUMBERS) this.now[n] = keys[a][n] + (keys[b][n] - keys[a][n]) * k;
  }

  /** `time`: the time of day (0..1). Follows the camera with the dome, the discs and the stars. */
  update(time, camera) {
    const angle = (time - 0.25) * TAU; // 0 at sunrise, a quarter turn at noon
    dir.copy(this.rise).multiplyScalar(Math.cos(angle)).addScaledVector(this.noon, Math.sin(angle));
    const height = dir.y;
    this.blend(height);
    const now = this.now;
    this.night = now.night;

    // The dome, the fog, the background.
    const colors = this.dome.geometry.attributes.color;
    for (let i = 0; i < this.heights.length; i++) {
      tmp.copy(now.skyHorizon).lerp(now.skyTop, this.heights[i]);
      colors.setXYZ(i, tmp.r, tmp.g, tmp.b);
    }
    colors.needsUpdate = true;
    this.dome.position.copy(camera.position);
    this.scene.background.copy(now.skyHorizon);
    this.scene.fog.color.copy(now.fog);

    // The sun and the moon, on opposite sides of the sky; the light comes from whichever is up.
    this.place(this.sun, dir, camera);
    this.place(this.moon, opposite.copy(dir).negate(), camera);
    this.sun.disc.material.color.copy(now.light);
    this.sun.glow.material.color.copy(now.light);
    const { hemi, sun } = this.lights;
    hemi.color.copy(now.hemiSky);
    hemi.groundColor.copy(now.hemiGround);
    hemi.intensity = now.hemi;
    sun.color.copy(now.light);
    sun.intensity = now.lightIntensity * smoothstep(0, D.horizonFade, Math.abs(height));
    this.lightDir.copy(height >= 0 ? dir : opposite); // the Renderer puts the light there (placeSun)

    // The stars turn with the sky and fade in as it darkens.
    this.stars.position.copy(camera.position);
    this.stars.quaternion.setFromAxisAngle(this.pole, angle);
    this.stars.material.opacity = now.stars;
    this.stars.visible = now.stars > 0;
    this.world.tintClouds(now.clouds);
  }

  place(body, direction, camera) {
    body.group.visible = direction.y > -D.horizonFade;
    body.group.position.copy(camera.position).addScaledVector(direction, body.distance);
    body.group.lookAt(camera.position);
  }
}
