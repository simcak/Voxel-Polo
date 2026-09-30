import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { bounceOff, boxOffset, pushOutFlat, removeInto } from './solids.js';
import { Region } from './Region.js';

const PC = CONFIG.pitch;
const FLOOR = 0;                 // the pitch and everything around it is flat at this height
const SQRT2 = Math.SQRT2;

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

/** Half-diagonals of a target's frame: `inner` touches the face, `centre` is the middle of the bar, `outer` its outside. */
export function frameSize(hoop) {
  return { inner: hoop.radius, centre: hoop.radius + SQRT2 * hoop.rim, outer: hoop.radius + 2 * SQRT2 * hoop.rim };
}

/**
 * The playing field as data for one pitch size, pair of teams and arena: the flight area, the floating
 * targets, the shallow water of the creases, the penalty boxes and the kickoff spots. Nothing here renders;
 * physics, rules, AI and the world all read their numbers from this object (it also runs on the LAN server).
 * The field is the same in every arena: an arena only decides the scenery around it.
 *
 * A target is a diamond (a square turned by 45°) standing upright in an x = const plane; its frame is a bar
 * of half-thickness `rim` along the diamond, as solid as the boxes of the penalty benches.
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
    this.solids = teams.flatMap((id) => this.benchSolids(id));
    this.solidReach = Math.max(...PC.bench.parts.map((p) => Math.hypot(Math.abs(p.at[0]) + p.size[0] / 2, Math.abs(p.at[2]) + p.size[2] / 2)));
    // An arena with free flight (CONFIG.arenas.*.roam): the land around it, open while `open` is set (before a match).
    this.region = CONFIG.arenas[this.arena].roam ? new Region(this, CONFIG.arenas[this.arena]) : null;
    this.open = false;
  }

  /** Free flight over the land around the arena (true) or the match inside it (false). */
  setOpen(open) {
    this.open = open && !!this.region;
  }

  /** Inside the arena: within the flight area and under its roof (always, when there is no land around it). */
  inArena(pos) {
    return this.region ? this.region.inArena(pos) : true;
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

  /** In the shallow water of either crease (on the grass, beyond a crease line), or in a river in free flight. */
  inWater(pos) {
    if (this.open && this.region.waterAt(pos)) return true;
    return Math.abs(pos.x) >= this.creaseX && (pos.x / this.surface.a) ** 2 + (pos.z / this.surface.b) ** 2 <= 1;
  }

  /** Where a point crosses a target face: 0 in the centre, 1 on the edge of the diamond, more outside it. */
  faceOffset(hoop, y, z) {
    return (Math.abs(y - hoop.pos.y) + Math.abs(z - hoop.pos.z)) / hoop.radius;
  }

  /** The ring of a target face a shot went through, from its faceOffset (null outside the face). */
  zoneAt(offset) {
    return PC.zones.find((z) => offset <= z.within) ?? null;
  }

  inOwnHalf(pos, teamId) {
    return pos.x * this.defendSide(teamId) >= 0;
  }

  // ── Space ────────────────────────────────────────────────────────────────
  /** Height of the floor under a point (flat everywhere around the pitch; the land in free flight). */
  groundAt(pos) {
    return this.open ? this.region.heightAt(pos.x, pos.z) : FLOOR;
  }

  /** Height of what you see under a point: the grass, the surface of the shallow water or of a river. */
  surfaceAt(pos) {
    if (this.open && this.region.waterAt(pos)) return this.region.waterLevel;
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
   * Returns 'wall' when the edge was in the way, otherwise ''. In free flight: the edge of the map ('edge').
   */
  confine(pos, vel = null) {
    if (this.open) return this.region.confine(pos, vel);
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
   * Distance from a point to the middle line of a target's frame bar; `out` becomes the unit direction
   * from the bar to the point. The diamond is folded into its first quadrant, where the bar is one segment.
   */
  rimOffset(hoop, pos, out) {
    const c = frameSize(hoop).centre;
    const u = pos.z - hoop.pos.z;
    const v = pos.y - hoop.pos.y;
    const t = clamp01((Math.abs(v) - Math.abs(u) + c) / (2 * c)); // along the segment from (c, 0) to (0, c)
    out.set(pos.x - hoop.pos.x, v - Math.sign(v || 1) * c * t, u - Math.sign(u || 1) * c * (1 - t));
    const d = out.length();
    if (d > 1e-6) out.divideScalar(d);
    return d;
  }

  /** Gap between a point and the nearest solid (a target frame or a part of a bench); `out` points away from it. */
  solidGap(pos, out) {
    let best = Infinity;
    for (const h of this.allHoops) {
      const d = this.rimOffset(h, pos, n) - h.rim;
      if (d < best) {
        best = d;
        out.copy(n);
      }
    }
    for (const box of this.nearSolids(pos, best)) {
      const d = boxOffset(box, pos, n);
      if (d < best) {
        best = d;
        out.copy(n);
      }
    }
    return best;
  }

  /**
   * Target frames and penalty benches (in free flight also the buildings) are solid: pushes a sphere (a rider,
   * a ball or the camera) out of every one it overlaps and bounces its velocity off with `restitution`.
   * Returns the speed it hit with (0 = no contact).
   */
  pushOffSolids(pos, vel, radius, restitution) {
    let impact = 0;
    for (const h of this.allHoops) {
      const reach = h.rim + radius;
      if (Math.abs(pos.x - h.pos.x) >= reach) continue; // a frame stands upright in its x = const plane
      const d = this.rimOffset(h, pos, n);
      if (d < reach && d > 1e-6) impact = Math.max(impact, bounceOff(pos, vel, n, reach - d, restitution));
    }
    for (const box of this.nearSolids(pos, radius)) {
      const d = boxOffset(box, pos, n);
      if (d < radius) impact = Math.max(impact, bounceOff(pos, vel, n, radius - d, restitution));
    }
    if (this.open) impact = Math.max(impact, this.region.pushOff(pos, vel, radius, restitution));
    return impact;
  }

  /** Moves a point on the ground (a walker, a dropped broom) sideways out of anything solid standing there. */
  clearFlat(pos, radius) {
    for (const box of this.nearSolids(pos, radius)) pushOutFlat(box, pos, radius);
    if (this.open) this.region.clearFlat(pos, radius);
  }

  /** Bench parts that may be within `range` of a point (a quick test around each bench). */
  nearSolids(pos, range) {
    const near = [];
    for (const box of this.solids) {
      if (Math.hypot(pos.x - box.bench.x, pos.z - box.bench.z) < this.solidReach + range) near.push(box);
    }
    return near;
  }

  /**
   * The parts of a team's penalty bench as boxes in world space: { center, half, yaw, color, bench }
   * (turned by `yaw` around the vertical, the open side facing the pitch), plus the pole down to the grass.
   */
  benchSolids(teamId) {
    const B = PC.bench;
    const seat = this.benchSpot(teamId);
    const deck = seat.y - B.deck;
    const yaw = Math.atan2(-seat.x, -seat.z);
    const bench = new THREE.Vector3(seat.x, deck, seat.z);
    const parts = B.parts.flatMap((p) => (p.mirror ? [p, { ...p, at: [-p.at[0], p.at[1], p.at[2]] }] : [p]));
    parts.push({ size: [B.pole, deck, B.pole], at: [0, -deck / 2, 0], color: 'woodDark' });
    const cos = Math.cos(yaw);
    const sin = Math.sin(yaw);
    return parts.map(({ size, at, color }) => ({
      center: new THREE.Vector3(seat.x + at[0] * cos + at[2] * sin, deck + at[1], seat.z - at[0] * sin + at[2] * cos),
      half: new THREE.Vector3(size[0] / 2, size[1] / 2, size[2] / 2),
      yaw,
      color,
      team: teamId,
      bench,
    }));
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
const clamp01 = (t) => Math.min(1, Math.max(0, t));
