import * as THREE from 'three';
import { CONFIG } from '../config.js';

const PC = CONFIG.pitch;
const W = CONFIG.world;
export const TEAM_IDS = Object.keys(CONFIG.teams);
export const otherTeam = (id) => TEAM_IDS.find((t) => t !== id);

export function pitchScale(sizeId) {
  return (PC.sizes.find((s) => s.id === sizeId) ?? PC.sizes.find((s) => s.id === PC.defaultSize) ?? { scale: 1 }).scale;
}

/**
 * Pitch geometry as data: every size, hoop and boundary for one pitch scale.
 * Nothing here renders; the world, rules and AI all read their numbers from this object.
 */
export class Pitch {
  constructor(scale = 1) {
    const follow = (k) => 1 + (scale - 1) * PC[k];
    this.scale = scale;
    this.heightScale = follow('hoopHeightFollow');
    this.surface = { a: PC.surface.a * scale, b: PC.surface.b * scale };
    this.bounds = { a: PC.bounds.a * scale, b: PC.bounds.b * scale, top: PC.bounds.top * this.heightScale };
    this.stands = { ...W.stands, a: W.stands.a * scale, b: W.stands.b * scale };
    this.lake = { ...W.lake, x: W.lake.x * scale, z: W.lake.z * scale };
    this.hoopX = PC.hoopX * follow('hoopDistanceFollow');
    const spacing = follow('hoopSpacingFollow');

    this.hoops = {};
    this.goalCenter = {};
    for (const id of TEAM_IDS) {
      const side = this.defendSide(id);
      this.hoops[id] = PC.hoops.map((h, index) => ({
        team: id,
        index,
        radius: h.radius,
        points: h.points,
        pos: new THREE.Vector3(side * this.hoopX, h.height * this.heightScale, h.z * spacing),
      }));
      const avgY = this.hoops[id].reduce((s, h) => s + h.pos.y, 0) / PC.hoops.length;
      this.goalCenter[id] = new THREE.Vector3(side * this.hoopX, avgY, 0);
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

  /** Distance of a point in front of (pitch side of) a team's hoop plane; negative = behind it. */
  frontDistance(pos, defendingTeam) {
    const side = this.defendSide(defendingTeam);
    return (side * this.hoopX - pos.x) * side;
  }

  /** True when a player of `attackingTeam` at `pos` is close enough for a goal to count. */
  inShootingZone(pos, attackingTeam) {
    return this.frontDistance(pos, otherTeam(attackingTeam)) <= CONFIG.rules.shootingLine;
  }

  inOwnHalf(pos, teamId) {
    return pos.x * this.defendSide(teamId) >= 0;
  }

  /** 0 at the centre, 1 on the flight boundary. */
  boundsRatio(pos) {
    return Math.sqrt((pos.x / this.bounds.a) ** 2 + (pos.z / this.bounds.b) ** 2);
  }

  /** Inward unit normal of the boundary ellipse at the position's angle. */
  inwardNormal(pos, out = new THREE.Vector3()) {
    const { a, b } = this.bounds;
    return out.set(-pos.x / (a * a), 0, -pos.z / (b * b)).normalize();
  }

  /** Pulls a point horizontally inside the ellipse (scaled by `margin`). */
  clampInside(pos, margin = 1) {
    const r = this.boundsRatio(pos);
    if (r > margin) {
      pos.x *= margin / r;
      pos.z *= margin / r;
    }
    return pos;
  }

  randomPoint(margin, minY, maxY, out = new THREE.Vector3()) {
    const angle = Math.random() * Math.PI * 2;
    const r = Math.sqrt(Math.random()) * margin;
    const h = this.heightScale;
    return out.set(Math.cos(angle) * r * this.bounds.a, (minY + Math.random() * (maxY - minY)) * h, Math.sin(angle) * r * this.bounds.b);
  }

  /** Where a fouler sits out his time: the team's penalty box at the side of the pitch, by the centre line. */
  benchSpot(teamId, out = new THREE.Vector3()) {
    return out.set(this.defendSide(teamId) * 9, 7 * this.heightScale, this.surface.b + 5);
  }

  /** Kickoff formation: each role has its own spot in the team's half. */
  formation(teamId, role, index, count) {
    const side = this.defendSide(teamId);
    const spread = count > 1 ? (index / (count - 1) - 0.5) * 2 : 0;
    const s = this.scale;
    const spots = {            // [distance from centre line, height, lateral spread]
      striker: [30 * s, 16, 20 * s],
      warden: [this.hoopX - 8, 16, 10],
      swatter: [48 * s, 22, 26 * s],
      tracker: [62 * s, 34, 10],
    };
    const [x, y, width] = spots[role] ?? [40 * s, 18, 20 * s];
    return new THREE.Vector3(side * x, y * this.heightScale, spread * width);
  }
}
