import * as THREE from 'three';
import { CONFIG } from '../config.js';

const M = CONFIG.match;

/** Score, clock, goal detection and the end of the match. */
export class Match {
  constructor(ctx) {
    this.ctx = ctx;
    this.prevBall = new THREE.Vector3();
    ctx.events.on('glint:caught', ({ rider }) => this.ctx.match === this && this.glintCaught(rider));
    this.reset();
  }

  reset() {
    this.teams = [...(this.ctx.pitch?.teams ?? [])];
    this.score = Object.fromEntries(this.teams.map((id) => [id, 0]));
    this.clock = 0;
    this.overtime = false;
    this.glintSpawned = false;
    this.over = false;
    this.winner = null;
    this.catcher = null;
    this.prevBall.copy(this.ctx.comet.pos);
  }

  get timeLeft() {
    return Math.max(0, M.minutes * 60 - this.clock);
  }

  update(dt) {
    if (this.over) return;
    const { ctx } = this;
    this.clock += dt;
    if (!this.glintSpawned && this.clock >= M.glintSpawnAfter) {
      this.glintSpawned = true;
      ctx.glint.spawn(ctx.pitch);
      ctx.events.emit('glint:spawn', {});
    }
    if (this.clock >= M.maxMinutes * 60) {
      this.finish(null);
      return;
    }
    if (!this.overtime && this.clock >= M.minutes * 60) {
      this.overtime = true;
      ctx.glint.tired = true;
      ctx.events.emit('overtime', {});
    }
    this.detectGoal();
  }

  /**
   * A goal is the Comet crossing a hoop's plane, inside the ring, moving away from the pitch.
   * It only counts when thrown from outside the crease; a shot from the sand bounces off and
   * carrying the Comet through a hoop never counts.
   */
  detectGoal() {
    const { comet, pitch } = this.ctx;
    const prev = this.prevBall;
    const cur = comet.pos;
    if (!comet.dead && prev.distanceToSquared(cur) < 400) {
      for (const team of pitch.teams) {
        const planeX = pitch.defendSide(team) * pitch.hoopX;
        const a = prev.x - planeX;
        const b = cur.x - planeX;
        if (a === 0 || Math.sign(a) === Math.sign(b) || Math.abs(cur.x) < Math.abs(prev.x)) continue;
        const t = a / (a - b);
        const y = prev.y + (cur.y - prev.y) * t;
        const z = prev.z + (cur.z - prev.z) * t;
        const hoop = pitch.defendedHoops(team).find((h) => Math.hypot(y - h.pos.y, z - h.pos.z) < h.radius);
        if (!hoop) continue;
        if (comet.holder) continue; // carried through: never a goal
        const attackers = pitch.otherTeam(team);
        if (comet.shotValid && comet.lastThrower?.team === attackers) this.goal(attackers, hoop);
        else this.deny(team, hoop, planeX);
        break;
      }
    }
    prev.copy(cur);
  }

  goal(team, hoop) {
    const { comet, events } = this.ctx;
    this.score[team] += hoop.points;
    const credited = comet.lastThrower?.team === team ? comet.lastThrower : null;
    if (credited) {
      credited.stats.goals++;
      credited.stats.points += hoop.points;
    }
    comet.dead = true;
    events.emit('goal', { team, scorer: credited, hoop, points: hoop.points });
  }

  /** Thrown from the crease (or not a shot at all): the hoop glows red and the Comet bounces back. */
  deny(defendingTeam, hoop, planeX) {
    const { comet, events } = this.ctx;
    const side = Math.sign(planeX);
    comet.vel.x = -Math.abs(comet.vel.x) * side;
    comet.vel.multiplyScalar(CONFIG.rules.deniedBounce);
    comet.pos.x = planeX - side * 0.6;
    comet.shotValid = false;
    events.emit('goal:denied', { team: defendingTeam, hoop });
  }

  glintCaught(rider) {
    if (this.over) return;
    this.score[rider.team] += M.glintPoints;
    this.finish(rider);
  }

  /** Ends the match: `catcher` is the tracker who sealed the Glint, or null when time ran out. */
  finish(catcher) {
    this.over = true;
    this.catcher = catcher;
    const [a, b] = this.teams;
    this.winner = this.score[a] === this.score[b] ? null : this.score[a] > this.score[b] ? a : b;
    this.ctx.events.emit('match:over', { winner: this.winner, catcher });
  }
}
