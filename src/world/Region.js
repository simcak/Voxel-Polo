import * as THREE from 'three';
import { bounceOff, pushOutFlat, removeInto, solidOffset } from './solids.js';
import { cityPlan } from './city/plan.js';
import { arenaShell } from './arenas/shells.js';

const n = new THREE.Vector3();
const inward = new THREE.Vector3();

/**
 * The land around an arena with free flight (CONFIG.arenas.*.roam), as physics: its ground and water, the edge of
 * the map, the ceiling, every solid building of the city and the shell of the arena (open at the top, so you fly in
 * over the roof). No rendering, so the LAN server has it too. The Pitch asks it while its `open` flag is set.
 */
export class Region {
  constructor(pitch, cfg) {
    const plan = cityPlan(cfg, pitch.scale);
    const R = cfg.roam;
    this.cfg = cfg;
    this.plan = plan;
    this.shape = plan.shape;
    this.grid = plan.grid;
    this.bounds = R.bounds;
    this.ceiling = R.ceiling;
    this.waterLevel = cfg.terrain.water.level;
    this.shell = arenaShell(cfg, pitch.bounds, pitch.scale);
    this.labels = [...plan.labels, { name: cfg.name, x: 0, z: 0 }];
    this.clearRadius = R.clearRadius;
    const [sx, sz] = R.spawn.at;
    this.spawnAt = new THREE.Vector3(sx + R.origin[0], 0, sz + R.origin[1]);
    this.spawnAt.y = this.heightAt(this.spawnAt.x, this.spawnAt.z) + R.spawn.height;
    this.spawnYaw = (R.spawn.yaw * Math.PI) / 180;
  }

  heightAt(x, z) {
    return this.shape.heightAt(x, z);
  }

  waterAt(pos) {
    return this.shape.waterAt(pos.x, pos.z);
  }

  /** Inside the arena: within the front wall of its stands and under its roof. */
  inArena(pos) {
    const { a, b } = this.shell.base;
    return (pos.x / a) ** 2 + (pos.z / b) ** 2 <= 1 && pos.y < this.shell.roof;
  }

  /** The edge of the map (an ellipse) and the ceiling. Returns 'edge' when the edge was in the way. */
  confine(pos, vel) {
    const B = this.bounds;
    const dx = pos.x - B.x;
    const dz = pos.z - B.z;
    const ratio = Math.sqrt((dx / B.a) ** 2 + (dz / B.b) ** 2);
    let hit = '';
    if (ratio > 1) {
      pos.x = B.x + dx / ratio;
      pos.z = B.z + dz / ratio;
      removeInto(vel, n.set(-dx / (B.a * B.a), 0, -dz / (B.b * B.b)).normalize());
      hit = 'edge';
    }
    if (pos.y > this.ceiling) {
      pos.y = this.ceiling;
      if (vel && vel.y > 0) vel.y = 0;
    }
    return hit;
  }

  /** Pushes a sphere out of the buildings and the arena shell (see Pitch.pushOffSolids). */
  pushOff(pos, vel, radius, restitution) {
    let impact = 0;
    for (const s of this.grid.near(pos.x, pos.z, radius)) {
      const d = solidOffset(s, pos, n);
      if (d < radius) impact = Math.max(impact, bounceOff(pos, vel, n, radius - d, restitution));
    }
    const d = this.shellOffset(pos, n);
    if (d < radius) impact = Math.max(impact, bounceOff(pos, vel, n, radius - d, restitution));
    return impact;
  }

  /** Moves a point on the ground sideways out of the buildings and the arena shell. */
  clearFlat(pos, radius) {
    for (const s of this.grid.near(pos.x, pos.z, radius)) pushOutFlat(s, pos, radius);
    const d = this.shellOffset(pos, n);
    if (d < radius && Math.abs(n.y) < 0.5) {
      pos.x += n.x * (radius - d);
      pos.z += n.z * (radius - d);
    }
  }

  /**
   * Distance from a point to the arena shell: the solid ring between the front wall of the stands and the facade,
   * from the ground to the roof. `out` becomes the direction away from it.
   */
  shellOffset(pos, out) {
    const { base, widest, roof } = this.shell;
    const flat = Math.hypot(pos.x, pos.z);
    if (flat < 1e-6) return Infinity;
    inward.set(-pos.x / flat, 0, -pos.z / flat);
    const rIn = Math.sqrt((pos.x / base.a) ** 2 + (pos.z / base.b) ** 2);
    const rOut = Math.sqrt((pos.x / widest.a) ** 2 + (pos.z / widest.b) ** 2);
    const toInner = flat - flat / rIn;   // > 0 out beyond the front wall
    const toOuter = flat / rOut - flat;  // > 0 inside the facade
    const above = pos.y - roof;
    if (toInner > 0 && toOuter > 0) {
      // Within the ring: out through the nearest of the front wall, the facade and the roof.
      if (above > 0) {
        out.set(0, 1, 0);
        return above;
      }
      const best = Math.min(toInner, toOuter, -above);
      if (best === -above) out.set(0, 1, 0);
      else if (best === toInner) out.copy(inward);
      else out.copy(inward).negate();
      return -best;
    }
    if (above > 0) return Infinity;
    if (toInner <= 0) {
      out.copy(inward);
      return -toInner;
    }
    out.copy(inward).negate();
    return -toOuter;
  }

  /** Where the `i`-th person starts the free flight: over the city's main square, side by side. */
  spawn(i, out = new THREE.Vector3()) {
    const R = this.cfg.roam;
    const side = i === 0 ? 0 : (i % 2 ? 1 : -1) * Math.ceil(i / 2);
    const right = new THREE.Vector3(-Math.cos(this.spawnYaw), 0, Math.sin(this.spawnYaw));
    return out.copy(this.spawnAt).addScaledVector(right, side * R.spawn.spread);
  }
}
