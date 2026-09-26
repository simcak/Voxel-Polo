import * as THREE from 'three';
import { CONFIG } from '../config.js';

const PC = CONFIG.pitch;
const FLOOR = 0;                 // the pitch and everything around it is flat at this height

/** Every team of the league. A match picks two of them. */
export const TEAM_IDS = Object.keys(CONFIG.teams);

export function pitchScale(sizeId) {
  return (PC.sizes.find((s) => s.id === sizeId) ?? PC.sizes.find((s) => s.id === PC.defaultSize) ?? { scale: 1 }).scale;
}

/** A known arena id (unknown ones fall back to the default arena). */
export function arenaId(id) {
  return CONFIG.arenas[id] ? id : CONFIG.world.defaultArena;
}

/** Two different, existing teams for a match: [attacks +X, attacks -X]. */
export function matchTeams(team, rival) {
  const a = CONFIG.teams[team] ? team : TEAM_IDS[0];
  const b = CONFIG.teams[rival] && rival !== a ? rival : TEAM_IDS.find((t) => t !== a);
  return [a, b];
}

/**
 * The playing field as data for one pitch size, pair of teams and arena: the flight area, the floating
 * targets, the shallow water of the creases, the penalty boxes and the kickoff spots. Nothing here renders;
 * physics, rules, AI and the world all read their numbers from this object (it also runs on the LAN server).
 * The field is the same in every arena: an arena only decides the scenery around it.
 */
export class Pitch {
  constructor({ scale = 1, teams = TEAM_IDS.slice(0, 2), arena } = {}) {
    const follow = (k) => 1 + (scale - 1) * PC[k];
    this.scale = scale;
    this.teams = teams;
    this.arena = arenaId(arena);
    this.heightScale = follow('hoopHeightFollow');
    this.surface = { a: PC.surface.a * scale, b: PC.surface.b * scale };
    this.bounds = { a: PC.bounds.a * scale, b: PC.bounds.b * scale, top: PC.bounds.top * this.heightScale };
    this.hoopX = PC.hoopX * follow('hoopDistanceFollow');
    this.creaseX = Math.max(0, this.hoopX - CONFIG.rules.creaseDepth); // |x| of the crease lines
    const spacing = follow('hoopSpacingFollow');

    this.hoops = {};
    this.goalCenter = {};
    for (const id of teams) {
      const side = this.defendSide(id);
      this.hoops[id] = PC.hoops.map((h, index) => ({
        team: id,
        index,
        radius: h.radius,
        rim: PC.hoopRim,
        pos: new THREE.Vector3(side * this.hoopX, h.height * this.heightScale, h.z * spacing),
      }));
      const avgY = this.hoops[id].reduce((s, h) => s + h.pos.y, 0) / PC.hoops.length;
      this.goalCenter[id] = new THREE.Vector3(side * this.hoopX, avgY, 0);
    }
    this.allHoops = teams.flatMap((id) => this.hoops[id]);
    // The box the frames of one goal fill (the same for both goals): wardens guard inside it.
    const own = this.hoops[teams[0]];
    this.hoopSpan = {
      minY: Math.min(...own.map((h) => h.pos.y)),
      maxY: Math.max(...own.map((h) => h.pos.y)),
      maxZ: Math.max(...own.map((h) => Math.abs(h.pos.z))),
    };
  }

  // ── Teams ────────────────────────────────────────────────────────────────
  otherTeam(teamId) {
    return teamId === this.teams[0] ? this.teams[1] : this.teams[0];
  }

  /** +1 when the team attacks towards +X (the first team of the match). */
  attackSign(teamId) {
    return teamId === this.teams[0] ? 1 : -1;
  }

  /** X side (-1/+1) of the targets a team defends. */
  defendSide(teamId) {
    return -this.attackSign(teamId);
  }

  defendedHoops(teamId) {
    return this.hoops[teamId];
  }

  attackedHoops(teamId) {
    return this.hoops[this.otherTeam(teamId)];
  }

  attackedGoal(teamId) {
    return this.goalCenter[this.otherTeam(teamId)];
  }

  ownGoal(teamId) {
    return this.goalCenter[teamId];
  }

  // ── Crease and targets ───────────────────────────────────────────────────
  /** Distance of a point in front of (pitch side of) a team's target plane; negative = behind it. */
  frontDistance(pos, defendingTeam) {
    const side = this.defendSide(defendingTeam);
    return (side * this.hoopX - pos.x) * side;
  }

  /** Inside the crease in front of (or behind) the targets of `defendingTeam`. */
  inCrease(pos, defendingTeam) {
    return this.frontDistance(pos, defendingTeam) <= CONFIG.rules.creaseDepth;
  }

  /** A goal only counts when thrown from outside the defending crease. */
  canScoreFrom(pos, attackingTeam) {
    return !this.inCrease(pos, this.otherTeam(attackingTeam));
  }

  /** In the shallow water of either crease (on the grass, beyond a crease line). */
  inWater(pos) {
    return Math.abs(pos.x) >= this.creaseX && (pos.x / this.surface.a) ** 2 + (pos.z / this.surface.b) ** 2 <= 1;
  }

  /** The ring of a target face a shot went through, from its distance to the centre (null outside the face). */
  zoneAt(hoop, distance) {
    return PC.zones.find((z) => distance <= z.within * hoop.radius) ?? null;
  }

  inOwnHalf(pos, teamId) {
    return pos.x * this.defendSide(teamId) >= 0;
  }

  // ── Space ────────────────────────────────────────────────────────────────
  /** Height of the floor under a point (flat everywhere). */
  groundAt() {
    return FLOOR;
  }

  /** Height of what you see under a point: the grass, or the surface of the shallow water. */
  surfaceAt(pos) {
    return this.groundAt(pos) + (this.inWater(pos) ? PC.waterDepth : 0);
  }

  /** 0 at the centre, 1 on the edge of the flight area. */
  boundsRatio(pos) {
    return Math.sqrt((pos.x / this.bounds.a) ** 2 + (pos.z / this.bounds.b) ** 2);
  }

  /** Inward unit normal of the boundary ellipse at the position's angle. */
  inwardNormal(pos, out = new THREE.Vector3()) {
    const { a, b } = this.bounds;
    return out.set(-pos.x / (a * a), 0, -pos.z / (b * b)).normalize();
  }

  /** Pulls a point horizontally inside the flight boundary ellipse (scaled by `margin`). */
  clampInside(pos, margin = 1) {
    const r = this.boundsRatio(pos);
    if (r > margin) {
      pos.x *= margin / r;
      pos.z *= margin / r;
    }
    return pos;
  }

  /**
   * Keeps a body (rider, walker, broom or camera) inside the flight area: an invisible wall around the
   * pitch and the ceiling. Moves `pos` and removes the part of `vel` pushing out.
   * Returns 'wall' when the edge was in the way, otherwise ''.
   */
  confine(pos, vel = null) {
    let hit = '';
    if (this.boundsRatio(pos) > 1) {
      this.clampInside(pos, 1);
      removeInto(vel, this.inwardNormal(pos, n));
      hit = 'wall';
    }
    if (pos.y > this.bounds.top) {
      pos.y = this.bounds.top;
      if (vel && vel.y > 0) vel.y = 0;
    }
    return hit;
  }

  /**
   * Distance from a point to the centre line of a target's frame tube; `out` becomes the unit direction
   * from the tube to the point. Infinity at the very middle of the target (it is open).
   */
  rimOffset(hoop, pos, out) {
    const dx = pos.x - hoop.pos.x;
    const dy = pos.y - hoop.pos.y;
    const dz = pos.z - hoop.pos.z;
    const rho = Math.hypot(dy, dz);
    if (rho < 1e-6) return Infinity;
    const k = (hoop.radius + hoop.rim) / rho; // closest point on the centre circle of the tube
    out.set(dx, dy - dy * k, dz - dz * k);
    const d = out.length();
    if (d > 1e-6) out.divideScalar(d);
    return d;
  }

  /** Gap between a point and the nearest target frame (its surface); `out` points away from that frame. */
  rimGap(pos, out) {
    let best = Infinity;
    for (const h of this.allHoops) {
      const d = this.rimOffset(h, pos, n) - h.rim;
      if (d < best) {
        best = d;
        out.copy(n);
      }
    }
    return best;
  }

  /**
   * Target frames are solid: pushes a sphere (a rider or a ball) out of every frame it overlaps and bounces
   * its velocity off with `restitution`. Returns the speed it hit a frame with (0 = no contact).
   */
  pushOffRims(pos, vel, radius, restitution) {
    let impact = 0;
    for (const h of this.allHoops) {
      const reach = h.rim + radius;
      if (Math.abs(pos.x - h.pos.x) >= reach) continue; // a frame stands upright in its x = const plane
      const d = this.rimOffset(h, pos, n);
      if (d >= reach || d < 1e-6) continue;
      pos.addScaledVector(n, reach - d);
      const into = vel ? vel.dot(n) : 0;
      if (into < 0) {
        vel.addScaledVector(n, -into * (1 + restitution));
        impact = Math.max(impact, -into);
      }
    }
    return impact;
  }

  randomPoint(margin, minY, maxY, out = new THREE.Vector3()) {
    const angle = Math.random() * Math.PI * 2;
    const r = Math.sqrt(Math.random()) * margin;
    const h = this.heightScale;
    return out.set(Math.cos(angle) * r * this.bounds.a, (minY + Math.random() * (maxY - minY)) * h, Math.sin(angle) * r * this.bounds.b);
  }

  // ── Spots ────────────────────────────────────────────────────────────────
  /** Where a fouler sits out his time: the team's penalty box at the side of the pitch, by the centre line. */
  benchSpot(teamId, out = new THREE.Vector3()) {
    const B = PC.bench;
    return out.set(this.defendSide(teamId) * B.x, B.height * this.heightScale, this.surface.b + B.out);
  }

  /** Kickoff formation: each role has its own spot in the team's half. */
  formation(teamId, role, index, count) {
    const f = PC.formation[role] ?? PC.formation.striker;
    const spread = count > 1 ? (index / (count - 1) - 0.5) * 2 : 0;
    const x = f.fromHoops === undefined ? f.x * this.scale : this.hoopX - f.fromHoops;
    return new THREE.Vector3(this.defendSide(teamId) * x, f.y * this.heightScale, spread * f.spread * this.scale);
  }

  /** Where the shooter of `teamId` takes a penalty shot: straight out from the rival targets, beyond their crease. */
  penaltySpot(teamId, out = new THREE.Vector3()) {
    const P = CONFIG.rules.penalty;
    const goal = this.attackedGoal(teamId);
    return out.set(goal.x - this.attackSign(teamId) * (CONFIG.rules.creaseDepth + P.distance), P.height * this.heightScale, 0);
  }
}

const n = new THREE.Vector3();

function removeInto(vel, normal) {
  if (!vel) return;
  const into = vel.dot(normal);
  if (into < 0) vel.addScaledVector(normal, -into);
}
