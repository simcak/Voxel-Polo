import * as THREE from 'three';
import { CONFIG } from '../config.js';

// Shared materials and tiny procedural pixel textures.
// Everything is cached so 14 riders do not create 14 copies of the same material.

const toonCache = new Map();
let gradient = null;

/** 3-step light ramp: gives every lit surface crisp pixel-art shading bands. */
function gradientMap() {
  if (gradient) return gradient;
  const data = new Uint8Array([150, 205, 255]);
  gradient = new THREE.DataTexture(data, data.length, 1, THREE.RedFormat);
  gradient.minFilter = gradient.magFilter = THREE.NearestFilter;
  gradient.needsUpdate = true;
  return gradient;
}

export function toon(color, options = {}) {
  const key = [color, ...Object.entries(options).map(([k, v]) => `${k}:${v?.uuid ?? v}`)].join('|');
  if (!toonCache.has(key)) {
    const material = new THREE.MeshToonMaterial({ color, gradientMap: gradientMap(), ...options });
    material.userData.shared = true; // cached: never disposed with a world rebuild
    toonCache.set(key, material);
  }
  return toonCache.get(key);
}

/** An uncached toon material, for surfaces that change colour at runtime (target tint, kits). */
export function toonFresh(color, options = {}) {
  return new THREE.MeshToonMaterial({ color, gradientMap: gradientMap(), ...options });
}

export function flat(color, options = {}) {
  return new THREE.MeshLambertMaterial({ color, flatShading: true, ...options });
}

export function unlit(color, options = {}) {
  return new THREE.MeshBasicMaterial({ color, ...options });
}

/**
 * Paints a small canvas and turns it into a crisp (nearest-filtered) texture.
 * `paint(ctx, size, rnd)` draws with plain canvas calls.
 */
export function pixelTexture(width, height, paint, { repeat = [1, 1], seed = 1 } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  paint(ctx, width, height, rnd);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestMipmapLinearFilter;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat[0], repeat[1]);
  return tex;
}

/** Sprinkles single pixels of a colour over the canvas. */
export function speckle(ctx, w, h, rnd, color, amount) {
  ctx.fillStyle = color;
  for (let i = 0; i < amount; i++) ctx.fillRect(Math.floor(rnd() * w), Math.floor(rnd() * h), 1, 1);
}

let voxel = null;

/**
 * The shared materials of the voxel models (render/voxels.js): `solid` for the lit cubes in their vertex colours,
 * `glow` for the cubes that shine (not lit by the sun, bright enough to bloom: × graphics.glow).
 */
export function voxelMaterials() {
  if (!voxel) {
    const V = CONFIG.voxels;
    voxel = {
      solid: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: V.roughness, metalness: V.metalness }),
      glow: new THREE.MeshBasicMaterial({ vertexColors: true }),
    };
    voxel.glow.color.setScalar(CONFIG.graphics.glow);
    for (const m of Object.values(voxel)) m.userData.shared = true; // never disposed with a world rebuild
  }
  return voxel;
}

/** A glowing material: unlit, `color` × `glow` (above 1 it blooms). Additive ones add light (flames, beams). */
export function glowMaterial(color, glow, { additive = false, opacity = 1, vertexColors = false } = {}) {
  const m = new THREE.MeshBasicMaterial({
    color, vertexColors, transparent: additive || opacity < 1, opacity, depthWrite: !additive && opacity >= 1,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  m.color.multiplyScalar(glow);
  return m;
}
