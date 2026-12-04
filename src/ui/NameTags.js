import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { el, trackSize } from './text.js';

const NT = CONFIG.nameTags;
const at = new THREE.Vector3();
const camDir = new THREE.Vector3();
const toTag = new THREE.Vector3();

/**
 * Names over the other players: DOM labels (so every letter and diacritic reads in the font of the page) projected
 * over their riders like the HUD's markers, the nearest few within nameTags.radius, fading out at its edge. A pool of
 * nodes is reused frame to frame.
 */
export class NameTags {
  constructor(root) {
    this.layer = root.querySelector('[data-nametags]');
    this.pool = [];
    this.size = trackSize(this.layer);
    this.shown = 0;               // nodes of the pool on screen after the last update
    this.reach = 1;               // × nameTags.radius (the graphics quality)
  }

  /** `tags`: [{ id, name, pos }] of who to name; `camera` the view; hidden when `shown` is false. */
  update(camera, tags, shown) {
    if (!this.shown && (!shown || !tags.length)) return; // nothing to name, nothing named
    const radius = NT.radius * this.reach;
    const near = shown ? tags.map((t) => ({ ...t, d: t.pos.distanceTo(camera.position) })).filter((t) => t.d < radius) : [];
    near.sort((a, b) => a.d - b.d);
    const list = near.slice(0, NT.max);
    const { w, h } = this.size;
    this.shown = list.length;
    camera.getWorldDirection(camDir);
    while (this.pool.length < list.length) this.pool.push(this.layer.appendChild(el('span', { class: 'nametag' })));
    this.pool.forEach((node, i) => {
      const t = list[i];
      node.hidden = !t || toTag.subVectors(t.pos, camera.position).dot(camDir) <= 0; // nothing behind the camera
      if (node.hidden) return;
      at.copy(t.pos).setY(t.pos.y + NT.lift).project(camera);
      if (node.textContent !== t.name) node.textContent = t.name;
      node.style.transform = `translate(${((at.x + 1) / 2) * w}px, ${((1 - at.y) / 2) * h}px) translate(-50%, -100%)`;
      node.style.opacity = String(Math.min(1, (1 - t.d / radius) / NT.fade));
    });
  }
}
