import * as THREE from 'three';
import { CONFIG } from '../config.js';

const M = CONFIG.match;
const R = CONFIG.rules;

/** Score, clock, goal detection and the end of the match: the first team to `match.targetScore` wins. */
export class Match {
  constructor(ctx) {
    this.ctx = ctx;
    this.prevBall = new THREE.Vector3();
    this.reset();
  }

  reset() {
    this.teams = [...(this.ctx.pitch?.teams ?? [])];
    this.score = Object.fromEntries(this.teams.map((id) => [id, 0]));
    this.clock = 0;
    this.over = false;
    this.winner = null;
    this.reason = null;         // why it ended: 'target' (a team reached the target score) or 'time' (maxMinutes)
    this.prevBall.copy(this.ctx.comet.pos);
  }

  /** `clockRuns`: false while the clock is stopped (a penalty shot); goals still count. */
  update(dt, clockRuns = true) {
    if (this.over) return;
    if (clockRuns) this.clock += dt;
    if (M.maxMinutes > 0 && this.clock >= M.maxMinutes * 60) {
      this.finish('time');
      return;
    }
    this.detectGoal();
  }

  /**
   * A goal is the Comet crossing a goal's plane inside its face, moving away from the pitch; the ring of the
   * face it went through decides the points. It only counts when thrown from outside the crease: a shot from
   * the water bounces off, and carrying the Comet through the goal never counts.
   */
  detectGoal() {
    const { comet, pitch } = this.ctx;
    const prev = this.prevBall;
    const cur = comet.pos;
    if (!comet.dead && prev.distanceToSquared(cur) < 400) {
      for (const team of pitch.teams) {
        const goal = pitch.goalOf(team);
        const planeX = goal.pos.x;
        const a = prev.x - planeX;
        const b = cur.x - planeX;
        if (a === 0 || Math.sign(a) === Math.sign(b) || Math.abs(cur.x) < Math.abs(prev.x)) continue;
        const t = a / (a - b);
        const offset = pitch.faceOffset(goal, prev.y + (cur.y - prev.y) * t, prev.z + (cur.z - prev.z) * t);
        if (offset >= 1 || comet.holder) continue; // missed, or carried through: never a goal
        const attackers = pitch.otherTeam(team);
        if (comet.shotValid && comet.lastThrower?.team === attackers) this.goal(attackers, goal, pitch.zoneAt(offset));
        else this.deny(team, goal);
        break;
      }
    }
    prev.copy(cur);
  }

  goal(team, goal, zone) {
    const { comet, events } = this.ctx;
    const { points, label = null } = zone;
    this.score[team] += points;
    const credited = comet.lastThrower?.team === team ? comet.lastThrower : null;
    if (credited) {
      credited.stats.goals++;
      credited.stats.points += points;
    }
    comet.dead = true;
    events.emit('goal', { team, scorer: credited, goal, points, label });
    this.checkTarget(team);
  }

  /** Thrown from the crease (or not a shot at all): the goal glows red and the Comet bounces back. */
  deny(defendingTeam, goal) {
    const { comet, events } = this.ctx;
    const side = Math.sign(goal.pos.x);
    comet.vel.x = -Math.abs(comet.vel.x) * side;
    comet.vel.multiplyScalar(R.deniedBounce);
    comet.pos.x = goal.pos.x - side * R.deniedPush;
    comet.shotValid = false;
    events.emit('goal:denied', { team: defendingTeam, goal });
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
