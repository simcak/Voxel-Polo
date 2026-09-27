import * as THREE from 'three';
import { CONFIG } from '../config.js';

const M = CONFIG.match;

/** Score, clock, goal detection and the end of the match: the first team to `match.targetScore` wins. */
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
    this.glintSpawned = false;
    this.over = false;
    this.winner = null;
    this.reason = null;         // why it ended: 'target' (a team reached the target score) or 'time' (maxMinutes)
    this.prevBall.copy(this.ctx.comet.pos);
  }

  /** `clockRuns`: false while the clock is stopped (a penalty shot); goals still count. */
  update(dt, clockRuns = true) {
    if (this.over) return;
    const { ctx } = this;
    if (clockRuns) this.clock += dt;
    if (!this.glintSpawned && this.clock >= M.glintSpawnAfter) {
      this.glintSpawned = true;
      ctx.glint.spawn(ctx.pitch);
      ctx.events.emit('glint:spawn', {});
    }
    if (M.maxMinutes > 0 && this.clock >= M.maxMinutes * 60) {
      this.finish('time');
      return;
    }
    this.detectGoal();
  }

  /**
   * A goal is the Comet crossing a target's plane inside its face, moving away from the pitch; the ring of the
   * face it went through decides the points. It only counts when thrown from outside the crease: a shot from
   * the water bounces off, and carrying the Comet through a target never counts.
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
        const hoop = pitch.defendedHoops(team).find((h) => pitch.faceOffset(h, y, z) < 1);
        if (!hoop) continue;
        if (comet.holder) continue; // carried through: never a goal
        const attackers = pitch.otherTeam(team);
        const zone = pitch.zoneAt(pitch.faceOffset(hoop, y, z));
        if (comet.shotValid && comet.lastThrower?.team === attackers) this.goal(attackers, hoop, zone);
        else this.deny(team, hoop, planeX);
        break;
      }
    }
    prev.copy(cur);
  }

  goal(team, hoop, zone) {
    const { comet, events } = this.ctx;
    const { points, label = null } = zone;
    this.score[team] += points;
    const credited = comet.lastThrower?.team === team ? comet.lastThrower : null;
    if (credited) {
      credited.stats.goals++;
      credited.stats.points += points;
    }
    comet.dead = true;
    events.emit('goal', { team, scorer: credited, hoop, points, label });
    this.checkTarget(team);
  }

  /** Thrown from the crease (or not a shot at all): the target glows red and the Comet bounces back. */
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
    this.checkTarget(rider.team);
  }

  checkTarget(team) {
    if (!this.over && this.score[team] >= M.targetScore) this.finish('target');
  }

  /** Ends the match (`reason`: 'target' or 'time'); the higher score wins. */
  finish(reason) {
    this.over = true;
    this.reason = reason;
    const [a, b] = this.teams;
    this.winner = this.score[a] === this.score[b] ? null : this.score[a] > this.score[b] ? a : b;
    this.ctx.events.emit('match:over', { winner: this.winner, reason });
  }
}
