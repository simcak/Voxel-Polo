import * as THREE from 'three';
import { CONFIG } from '../config.js';

const PC = CONFIG.pitch;
export const TEAM_IDS = Object.keys(CONFIG.teams);
export const otherTeam = (id) => TEAM_IDS.find((t) => t !== id);

/** Pitch geometry as data: hoops, bounds and start positions. No rendering here. */
export class Pitch {
  constructor() {
    this.hoops = {};
    this.goalCenter = {};
    for (const id of TEAM_IDS) {
      const side = this.defendSide(id);
      this.hoops[id] = PC.hoops.map((h) => new THREE.Vector3(side * PC.hoopX, h.height, h.z));
      const avgY = PC.hoops.reduce((s, h) => s + h.height, 0) / PC.hoops.length;
      this.goalCenter[id] = new THREE.Vector3(side * PC.hoopX, avgY, 0);
    }
  }

  /** +1 when the team attacks towards +X. */
  attackSign(teamId) {
    return CONFIG.teams[teamId].attacksPositiveX ? 1 : -1;
  }

  /** X side (-1/+1) of the hoops a team defends. */
  defendSide(teamId) {
    return -this.attackSign(teamId);
  }

  defendedHoops(teamId) {
    return this.hoops[teamId];
  }

  attackedHoops(teamId) {
    return this.hoops[otherTeam(teamId)];
  }

  attackedGoal(teamId) {
    return this.goalCenter[otherTeam(teamId)];
  }

  ownGoal(teamId) {
    return this.goalCenter[teamId];
  }

  /** 0 at the centre, 1 on the flight boundary. */
  boundsRatio(pos) {
    const { a, b } = PC.bounds;
    return Math.sqrt((pos.x / a) ** 2 + (pos.z / b) ** 2);
  }

  /** Inward unit normal of the boundary ellipse at the position's angle. */
  inwardNormal(pos, out = new THREE.Vector3()) {
    const { a, b } = PC.bounds;
    return out.set(-pos.x / (a * a), 0, -pos.z / (b * b)).normalize();
  }

  /** Pulls a point horizontally inside the ellipse (scaled by `margin`). */
  clampInside(pos, margin = 1) {
    const r = this.boundsRatio(pos);
    if (r > margin) {
      const k = margin / r;
      pos.x *= k;
      pos.z *= k;
    }
    return pos;
  }

  randomPoint(margin, minY, maxY, out = new THREE.Vector3()) {
    const angle = Math.random() * Math.PI * 2;
    const r = Math.sqrt(Math.random()) * margin;
    return out.set(Math.cos(angle) * r * PC.bounds.a, minY + Math.random() * (maxY - minY), Math.sin(angle) * r * PC.bounds.b);
  }

  /** Kickoff formation: each role has its own spot in the team's half. */
  formation(teamId, role, index, count) {
    const side = this.defendSide(teamId);
    const spread = count > 1 ? (index / (count - 1) - 0.5) * 2 : 0;
    const spots = {            // [distance from centre line, height, lateral spread]
      striker: [30, 16, 20],
      warden: [PC.hoopX - 8, 16, 10],
      swatter: [48, 22, 26],
      tracker: [62, 34, 10],
    };
    const [x, y, width] = spots[role] ?? [40, 18, 20];
    return new THREE.Vector3(side * x, y, spread * width);
  }
}
