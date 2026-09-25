import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { DEG, TAU, clamp, lerp, smoothstep, wrapAngle } from '../core/math.js';

const PC = CONFIG.pitch;
const HO = PC.holes;
const W = CONFIG.world;
const RIDER = 1;                 // radius a rider keeps from walls, rock and stands
const TOWER = { halfWidth: 4.3, halfDepth: 3.4, extraHeight: 10 }; // a stand tower as a solid box

/** Every team of the league. A match picks two of them. */
export const TEAM_IDS = Object.keys(CONFIG.teams);

export function pitchScale(sizeId) {
  return (PC.sizes.find((s) => s.id === sizeId) ?? PC.sizes.find((s) => s.id === PC.defaultSize) ?? { scale: 1 }).scale;
}

/** Two different, existing teams for a match: [attacks +X, attacks -X]. */
export function matchTeams(team, rival) {
  const a = CONFIG.teams[team] ? team : TEAM_IDS[0];
  const b = CONFIG.teams[rival] && rival !== a ? rival : TEAM_IDS.find((t) => t !== a);
  return [a, b];
}

/**
 * Pitch geometry as data for one pitch scale and one pair of teams: hoops, crease, terrain,
 * the stands, gates, pits and tunnels. Nothing here renders; physics, rules, AI and the world
 * all read their numbers from this object (it also runs on the LAN server).
 */
export class Pitch {
  constructor(scale = 1, teams = TEAM_IDS.slice(0, 2)) {
    const follow = (k) => 1 + (scale - 1) * PC[k];
    this.scale = scale;
    this.teams = teams;
    this.heightScale = follow('hoopHeightFollow');
    this.surface = { a: PC.surface.a * scale, b: PC.surface.b * scale };
    this.bounds = { a: PC.bounds.a * scale, b: PC.bounds.b * scale, top: PC.bounds.top * this.heightScale };
    this.stands = { ...W.stands, a: W.stands.a * scale, b: W.stands.b * scale };
    this.lake = { ...W.lake, x: W.lake.x * scale, z: W.lake.z * scale };
    this.hoopX = PC.hoopX * follow('hoopDistanceFollow');
    this.creaseX = Math.max(4, this.hoopX - CONFIG.rules.creaseDepth); // |x| of the crease lines
    const spacing = follow('hoopSpacingFollow');

    this.hoops = {};
    this.goalCenter = {};
    for (const id of teams) {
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
    this.buildStands();
    this.buildHoles();
  }

  // ── Teams ────────────────────────────────────────────────────────────────
  otherTeam(teamId) {
    return teamId === this.teams[0] ? this.teams[1] : this.teams[0];
  }

  /** +1 when the team attacks towards +X (the first team of the match). */
  attackSign(teamId) {
    return teamId === this.teams[0] ? 1 : -1;
  }

  /** X side (-1/+1) of the hoops a team defends. */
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

  // ── Crease ───────────────────────────────────────────────────────────────
  /** Distance of a point in front of (pitch side of) a team's hoop plane; negative = behind it. */
  frontDistance(pos, defendingTeam) {
    const side = this.defendSide(defendingTeam);
    return (side * this.hoopX - pos.x) * side;
  }

  /** Inside the sand in front of (or behind) the hoops of `defendingTeam`. */
  inCrease(pos, defendingTeam) {
    return this.frontDistance(pos, defendingTeam) <= CONFIG.rules.creaseDepth;
  }

  /** A goal only counts when thrown from outside the defending crease. */
  canScoreFrom(pos, attackingTeam) {
    return !this.inCrease(pos, this.otherTeam(attackingTeam));
  }

  /** Standing on sand (either crease, on the grass). */
  onSand(pos) {
    return Math.abs(pos.x) >= this.creaseX && (pos.x / this.surface.a) ** 2 + (pos.z / this.surface.b) ** 2 <= 1;
  }

  inOwnHalf(pos, teamId) {
    return pos.x * this.defendSide(teamId) >= 0;
  }

  // ── Terrain ──────────────────────────────────────────────────────────────
  /** 0 = the centre, 1 = the stands. */
  standsRatio(pos) {
    return Math.sqrt((pos.x / this.stands.a) ** 2 + (pos.z / this.stands.b) ** 2);
  }

  /** Ground height: flat inside and around the stadium, rolling hills further out, a lake to the south. */
  heightAt(x, z) {
    const S = this.stands;
    const e = Math.sqrt((x / S.a) ** 2 + (z / S.b) ** 2);
    const s = W.hills.scale;
    const n =
      Math.sin(x * s) * Math.cos(z * s * 1.3) +
      0.6 * Math.sin(x * s * 2.3 + 1.7) * Math.sin(z * s * 1.9 + 0.4) +
      0.3 * Math.sin((x + z) * s * 4.1);
    let h = ((n / 1.9) * 0.5 + 0.5) * W.hills.amplitude * smoothstep(HO.ring.outer - 0.1, 2.1, e);
    const L = this.lake;
    const d = ((x - L.x) / L.rx) ** 2 + ((z - L.z) / L.rz) ** 2;
    if (d < 1.6) h = lerp(-4, h, smoothstep(0.55, 1.6, d));
    return h;
  }

  /** The floor under a point: a pit or tunnel floor when you are down in one, otherwise the terrain. */
  groundAt(pos) {
    const tunnel = pos.y < HO.tunnel.ceiling ? this.tunnelAt(pos) : null; // only when you are in it, not above it
    if (tunnel) return tunnel.floor;
    const hole = this.holeAt(pos);
    return hole ? hole.floor : this.heightAt(pos.x, pos.z);
  }

  // ── Stands, gates, pits and tunnels ──────────────────────────────────────
  /** Ellipse angle (0 = +X end, 90° = the side with the penalty boxes) of a point, as the stands are laid out. */
  angleOf(pos) {
    return Math.atan2(pos.z / this.stands.b, pos.x / this.stands.a);
  }

  pointAt(angle, ratio, a = this.stands.a, b = this.stands.b, out = new THREE.Vector3()) {
    return out.set(Math.cos(angle) * a * ratio, 0, Math.sin(angle) * b * ratio);
  }

  buildStands() {
    const S = this.stands;
    this.towers = [];
    for (let i = 0; i < S.towers; i++) {
      const angle = ((i + 0.5) / S.towers) * TAU;
      const pos = this.pointAt(angle, 1);
      const yaw = Math.atan2(-pos.x, -pos.z); // faces the centre
      this.towers.push({ angle, pos, yaw, cos: Math.cos(yaw), sin: Math.sin(yaw), top: S.height + TOWER.extraHeight });
    }
  }

  buildHoles() {
    this.gates = HO.gates.map((deg) => {
      const angle = deg * DEG;
      return { angle, halfWidth: HO.gateHalfWidth * DEG, top: HO.gateTop * this.heightScale, pos: this.pointAt(angle, 1) };
    });
    const T = HO.tunnel;
    this.tunnels = HO.pits.map((deg) => {
      const angle = deg * DEG;
      const pit = this.pointAt(angle, HO.pitAt, this.bounds.a, this.bounds.b);
      const dir = new THREE.Vector3(pit.x, 0, pit.z).normalize();
      // The corridor runs straight out from the pit to where the exit shaft rises into the outer ring.
      const k = T.exitAt / Math.hypot(dir.x / this.stands.a, dir.z / this.stands.b);
      const exit = dir.clone().multiplyScalar(k);
      return {
        angle,
        pit: { x: pit.x, z: pit.z, r: HO.pitRadius, floor: T.floor },
        exit: { x: exit.x, z: exit.z, r: T.exitRadius, floor: T.floor },
        start: pit,
        dir,
        perp: new THREE.Vector3(-dir.z, 0, dir.x),
        length: exit.length() - pit.length(),
        halfWidth: T.halfWidth,
        floor: T.floor,
        ceiling: T.ceiling,
      };
    });
  }

  /** A pit or exit shaft (a round hole in the ground) under this point, if any. */
  holeAt(pos) {
    for (const t of this.tunnels) {
      for (const h of [t.pit, t.exit]) if ((pos.x - h.x) ** 2 + (pos.z - h.z) ** 2 < h.r * h.r) return h;
    }
    return null;
  }

  /** The tunnel whose corridor (under the ground) contains this point horizontally, if any. */
  tunnelAt(pos) {
    for (const t of this.tunnels) {
      const u = (pos.x - t.start.x) * t.dir.x + (pos.z - t.start.z) * t.dir.z;
      const v = (pos.x - t.start.x) * t.perp.x + (pos.z - t.start.z) * t.perp.z;
      if (u >= 0 && u <= t.length && Math.abs(v) <= t.halfWidth) return t;
    }
    return null;
  }

  gateAt(pos) {
    const angle = this.angleOf(pos);
    return this.gates.find((g) => Math.abs(wrapAngle(angle - g.angle)) <= g.halfWidth && pos.y <= g.top) ?? null;
  }

  /** 0 at the centre, 1 on the inner flight boundary (the pitch itself). */
  boundsRatio(pos) {
    return Math.sqrt((pos.x / this.bounds.a) ** 2 + (pos.z / this.bounds.b) ** 2);
  }

  /** On the pitch itself (not out in the ring, a gate or underground). Balls and the Comet stay here. */
  inArena(pos) {
    return this.boundsRatio(pos) <= 1 && pos.y >= -0.5;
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
   * Keeps a body (rider, walker or camera) inside the space you can fly in: the pitch, the gates,
   * the outer ring, the pits and tunnels, and out of the stand towers. Moves `pos` and removes the part
   * of `vel` pushing into a wall. Returns 'wall' (the invisible edge of the pitch between the gates),
   * 'edge' (the far side or top of the outer ring), 'solid' (stands, rock) or '' when nothing was in the way.
   */
  confine(pos, vel = null, radius = RIDER) {
    let hit = '';
    if (pos.y < -0.2) {
      if (this.confineUnderground(pos, vel, radius)) hit = 'solid';
    } else {
      const ring = this.standsRatio(pos);
      const inPitch = this.boundsRatio(pos) <= 1;
      const inRing = ring >= HO.ring.inner && ring <= HO.ring.outer;
      if (!inPitch && !inRing && !this.gateAt(pos)) {
        hit = ring > HO.ring.outer ? 'edge' : 'wall';
        if (ring < 1) {
          // Between the pitch and the stands: back onto the pitch.
          this.clampInside(pos, 1);
          this.inwardNormal(pos, n);
        } else {
          // Behind the stands or beyond the ring: back into the ring.
          const target = ring > HO.ring.outer ? HO.ring.outer : HO.ring.inner;
          pos.x *= target / ring;
          pos.z *= target / ring;
          n.set(pos.x / this.stands.a ** 2, 0, pos.z / this.stands.b ** 2).normalize();
          if (target === HO.ring.outer) n.negate();
        }
        removeInto(vel, n);
      }
      if (inRing && !inPitch && pos.y > HO.ring.top) {
        pos.y = HO.ring.top;
        if (vel && vel.y > 0) vel.y = 0;
        hit ||= 'edge';
      }
      if (ring > 0.85 && this.pushOutOfTowers(pos, vel, radius)) hit ||= 'solid';
    }
    if (pos.y > this.bounds.top) {
      pos.y = this.bounds.top;
      if (vel && vel.y > 0) vel.y = 0;
    }
    return hit;
  }

  /** Underground you can only be inside a pit, its tunnel or the exit shaft. */
  confineUnderground(pos, vel, radius) {
    let best = null;
    let bestD = Infinity;
    for (const t of this.tunnels) {
      for (const h of [t.pit, t.exit]) {
        const dx = pos.x - h.x;
        const dz = pos.z - h.z;
        const d = Math.hypot(dx, dz);
        const room = h.r - radius;
        if (d <= room) return false; // inside a shaft: open to the sky
        if (d - room < bestD) {
          bestD = d - room;
          best = { x: h.x + (dx / d) * room, y: pos.y, z: h.z + (dz / d) * room };
        }
      }
      const u = (pos.x - t.start.x) * t.dir.x + (pos.z - t.start.z) * t.dir.z;
      const v = (pos.x - t.start.x) * t.perp.x + (pos.z - t.start.z) * t.perp.z;
      const cu = clamp(u, 0, t.length);
      const room = t.halfWidth - radius;
      const cv = clamp(v, -room, room);
      const cy = Math.min(pos.y, t.ceiling - radius);
      const d = Math.hypot(u - cu, v - cv, pos.y - cy);
      if (d === 0) return false;
      if (d < bestD) {
        bestD = d;
        best = { x: t.start.x + t.dir.x * cu + t.perp.x * cv, y: cy, z: t.start.z + t.dir.z * cu + t.perp.z * cv };
      }
    }
    if (!best) return false;
    n.set(best.x - pos.x, best.y - pos.y, best.z - pos.z);
    pos.set(best.x, best.y, best.z);
    if (vel && n.lengthSq() > 1e-8) {
      n.normalize();
      const into = vel.dot(n);
      if (into < 0) vel.addScaledVector(n, -into);
    }
    return true;
  }

  /** The stand towers are solid. */
  pushOutOfTowers(pos, vel, radius) {
    let hit = false;
    for (const t of this.towers) {
      if (pos.y > t.top + radius) continue;
      const dx = pos.x - t.pos.x;
      const dz = pos.z - t.pos.z;
      // Tower-local axes: lx across the tower, lz towards the centre of the pitch.
      const lx = dx * t.cos - dz * t.sin;
      const lz = dx * t.sin + dz * t.cos;
      const ox = TOWER.halfWidth + radius - Math.abs(lx);
      const oz = TOWER.halfDepth + radius - Math.abs(lz);
      if (ox <= 0 || oz <= 0) continue;
      hit = true;
      if (ox < oz) {
        const s = Math.sign(lx) || 1;
        n.set(s * t.cos, 0, -s * t.sin);
        pos.addScaledVector(n, ox);
      } else {
        const s = Math.sign(lz) || 1;
        n.set(s * t.sin, 0, s * t.cos);
        pos.addScaledVector(n, oz);
      }
      removeInto(vel, n);
    }
    return hit;
  }

  /**
   * Next waypoint for a bot that ended up off the pitch: up out of a tunnel, back through the
   * nearest gate, or null when it is on the pitch already.
   */
  routeInside(pos, out = new THREE.Vector3()) {
    if (this.inArena(pos)) return null;
    if (pos.y < 0) {
      const t = this.tunnelAt(pos) ?? this.tunnels.reduce((a, b) => (dist2(pos, a.pit) < dist2(pos, b.pit) ? a : b));
      return out.set(t.pit.x, 8, t.pit.z);
    }
    const angle = this.angleOf(pos);
    const gate = this.gates.reduce((a, b) => (Math.abs(wrapAngle(angle - a.angle)) < Math.abs(wrapAngle(angle - b.angle)) ? a : b));
    const y = clamp(pos.y, 4, gate.top - 4);
    if (Math.abs(wrapAngle(angle - gate.angle)) < gate.halfWidth * 0.6) {
      return this.pointAt(gate.angle, 0.8, this.bounds.a, this.bounds.b, out).setY(y);
    }
    return this.pointAt(gate.angle, HO.ring.inner + 0.06, this.stands.a, this.stands.b, out).setY(y);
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

const n = new THREE.Vector3();
const dist2 = (p, h) => (p.x - h.x) ** 2 + (p.z - h.z) ** 2;

function removeInto(vel, normal) {
  if (!vel) return;
  const into = vel.dot(normal);
  if (into < 0) vel.addScaledVector(normal, -into);
}
