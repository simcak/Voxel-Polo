import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { iconSprite } from '../render/iconSprites.js';
import { unlit } from '../render/materials.js';

const PO = CONFIG.poi;
const H = PO.highlight;
const beamGeometry = new THREE.CylinderGeometry(PO.beam.radius, PO.beam.radius, PO.beam.height, 8, 1, true).translate(0, PO.beam.height / 2, 0);
const boxGeometry = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);

/** The index of a house in the city plan from an auction's buildingId '<worldId>:<index>'. */
export const houseIndex = (buildingId, worldId) => {
  const [world, index] = String(buildingId).split(':');
  return world === worldId ? Number(index) : -1;
};

/**
 * The places of the city in 3D (GET /map/pois): a beam of light in the colour of its kind and its pixel icon floating
 * above, drawn within `poi.viewRadius` and fading out at the edge; houses up for auction glow. `nearest()` tells which
 * place the player can enter now (close and slow enough).
 */
export class Pois {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    scene.add(this.root);
    this.items = [];              // { poi, group, icon, materials }
    this.houses = [];             // { mesh, material }
    this.key = '';
  }

  /** Rebuilds the markers when the places, the auctions or the city changed. */
  set(pois, auctions, region, worldId) {
    const key = region ? `${worldId}|${pois.map((p) => `${p.id}@${p.position.x},${p.position.z}`).join()}|${auctions.map((a) => a.buildingId).join()}` : '';
    if (key === this.key && region === this.region) return;
    this.key = key;
    this.region = region;
    this.clear();
    if (!region) return;
    for (const poi of pois) {
      const kind = PO.kinds[poi.kind];
      if (!kind || poi.kind === 'ARENA') continue; // the arena shows itself
      const group = new THREE.Group();
      const ground = Math.max(poi.position.y, region.heightAt(poi.position.x, poi.position.z));
      group.position.set(poi.position.x, ground, poi.position.z);
      const beamMaterial = unlit(kind.color, { transparent: true, opacity: PO.beam.opacity, depthWrite: false, side: THREE.DoubleSide });
      const icon = iconSprite(kind.icon, PO.icon.size, false);
      icon.position.y = PO.icon.lift;
      group.add(new THREE.Mesh(beamGeometry, beamMaterial), icon);
      this.root.add(group);
      this.items.push({ poi, group, icon, materials: [beamMaterial, icon.material], base: [PO.beam.opacity, 1] });
    }
    for (const a of auctions) {
      const house = region.plan.houses[houseIndex(a.buildingId, worldId)];
      if (!house) continue;
      const material = unlit(H.color, { transparent: true, opacity: H.opacity, depthWrite: false });
      const mesh = new THREE.Mesh(boxGeometry, material);
      mesh.position.set(house.x, house.y, house.z);
      mesh.rotation.y = house.yaw;
      mesh.scale.set(house.w + 2 * H.margin, house.h + house.d * H.roof + H.margin, house.d + 2 * H.margin);
      this.root.add(mesh);
      this.houses.push({ mesh, material });
    }
  }

  clear() {
    for (const item of this.items) item.materials[0].dispose();
    for (const h of this.houses) h.material.dispose();
    this.root.clear();
    this.items = [];
    this.houses = [];
  }

  update(time, camera, visible) {
    this.root.visible = visible;
    if (!visible) return;
    const far = PO.viewRadius;
    const fadeFrom = far * (1 - PO.fade);
    const [nearHidden, nearShown] = PO.nearFade;
    for (const item of this.items) {
      const d = item.group.position.distanceTo(camera.position);
      item.group.visible = d < far;
      if (!item.group.visible) continue;
      const k = d < fadeFrom ? 1 : 1 - (d - fadeFrom) / (far - fadeFrom);
      // A beam you fly into must not cover the view: it fades out close to its axis.
      const axis = Math.hypot(camera.position.x - item.group.position.x, camera.position.z - item.group.position.z);
      const near = Math.min(1, Math.max(0, (axis - nearHidden) / (nearShown - nearHidden)));
      item.materials[0].opacity = item.base[0] * k * near;
      item.materials[1].opacity = item.base[1] * k;
      item.icon.position.y = PO.icon.lift + Math.sin(time * PO.icon.bob[1] + item.group.position.x) * PO.icon.bob[0];
    }
    const pulse = H.opacity + Math.sin(time * H.pulse[1]) * H.pulse[0];
    for (const h of this.houses) h.material.opacity = pulse;
  }

  /** The place the player could enter: the nearest within `interact.radius`, flying slower than `maxSpeed`. */
  nearest(pos, speed) {
    if (speed > PO.interact.maxSpeed) return null;
    let best = null;
    let bestD = PO.interact.radius;
    for (const { poi, group } of this.items) {
      const above = Math.max(0, Math.abs(pos.y - group.position.y) - PO.interact.height);
      const d = Math.hypot(group.position.x - pos.x, group.position.z - pos.z, above);
      if (d < bestD) {
        bestD = d;
        best = poi;
      }
    }
    return best;
  }
}
