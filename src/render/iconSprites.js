import * as THREE from 'three';
import { iconArt } from '../ui/icons.js';
import { pixelTexture } from './materials.js';

const ART = 8;                   // icons are 8 × 8 pixels (ui/icons.js)
const textures = new Map();

/** A pixel icon of ui/icons.js as a texture (one per icon, shared), or null for an unknown one. */
export function iconTexture(name) {
  if (!textures.has(name)) {
    const art = iconArt(name);
    textures.set(name, art && pixelTexture(ART, ART, (g) => {
      art.rows.forEach((row, y) => [...row].forEach((ch, x) => {
        if (!art.colors[ch]) return;
        g.fillStyle = art.colors[ch];
        g.fillRect(x, y, 1, 1);
      }));
    }));
  }
  return textures.get(name);
}

/**
 * A sprite showing a pixel icon. `screen` true: a constant size on screen (`size` share of it, drawn over everything);
 * false: `size` metres in the world.
 */
export function iconSprite(name, size, screen) {
  const material = new THREE.SpriteMaterial({ map: iconTexture(name), transparent: true, sizeAttenuation: !screen, depthTest: !screen, depthWrite: false });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(size, size, 1);
  if (screen) sprite.renderOrder = 6;
  return sprite;
}
