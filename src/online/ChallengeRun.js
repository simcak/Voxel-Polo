import { CONFIG } from '../config.js';
import { CHALLENGE_PROOF } from '../../shared/src/constants.js';
import { EVENTS } from '../../shared/src/events.js';
import { ringPassed } from '../world/ringMath.js';
import { formatSeconds } from '../core/format.js';
import { fmt } from '../ui/text.js';

const MS = 1000;

/**
 * Flying a challenge of the city: a RINGS run asks the server to start (challenge:start → challenge:started with the
 * token), counts down, times the flight, notes when each ring is passed and samples the flight at
 * CHALLENGE_PROOF.sampleHz for the ChallengeProof, then sends the attempt and shows the leaderboard and the reward.
 * A DISCOVERY counts by flying to its place. The server checks the proof; the client only reports.
 */
export class ChallengeRun {
  constructor(game) {
    this.game = game;
    this.run = null;
    this.pending = null;
    this.tried = new Set();       // discoveries already reported this session
    game.online.ready.then(() => game.online.realtime.on(EVENTS.CHALLENGE_STARTED, (e) => this.begin(e)));
  }

  get T() {
    return CONFIG.ui.challenge;
  }

  /** Asks the server to start a RINGS challenge. */
  request(challenge) {
    if (this.run) return;
    this.pending = challenge;
    this.game.online.realtime.send(EVENTS.CHALLENGE_START, { challengeId: challenge.id });
  }

  begin({ challengeId, token }) {
    const c = this.pending;
    if (!c || c.id !== challengeId) return;
    this.pending = null;
    const p = this.game.ctx.player.pos;
    this.run = {
      challenge: c, challengeId, token, next: 0, ringTimesMs: [], samples: [], sampleAt: 0,
      countdown: CONFIG.challenges.countdown, clock: -CONFIG.challenges.countdown * MS, last: { x: p.x, y: p.y, z: p.z },
    };
  }

  cancel(reasonKey) {
    if (!this.run) return;
    this.run = null;
    if (reasonKey) this.game.toasts.show({ kind: 'WARNING', title: this.T[reasonKey] });
  }

  /** Every frame while flying over the city (and to cancel a run that left it). */
  update(dt, roaming) {
    const run = this.run;
    if (!roaming) {
      this.cancel(run ? 'left' : null);
      return;
    }
    this.discover();
    if (!run) return;
    const p = this.game.ctx.player.pos;
    run.clock += dt * MS;
    const now = { x: p.x, y: p.y, z: p.z };
    if (run.clock >= 0) {
      if (run.clock >= run.sampleAt) {
        run.samples.push([Math.round(run.clock), ...[now.x, now.y, now.z].map((v) => Math.round(v * 100) / 100)]);
        run.sampleAt += MS / CHALLENGE_PROOF.sampleHz;
      }
      const ring = run.challenge.rings[run.next];
      if (ring && ringPassed(run.last, now, ring)) {
        run.ringTimesMs.push(Math.round(run.clock));
        run.next += 1;
        this.game.sfx.play(run.next === run.challenge.rings.length ? 'goal' : 'beacon');
        if (run.next === run.challenge.rings.length) this.finish();
      }
      if (this.run && run.clock > run.challenge.timeLimitSec * MS) this.cancel('timeUp');
    }
    run.last = now;
  }

  async finish() {
    const run = this.run;
    this.run = null;
    const online = this.game.online;
    const timeMs = run.ringTimesMs.at(-1);
    const result = await online.attempt(online.api.attempt({ id: run.challengeId, timeMs, proof: { token: run.token, ringTimesMs: run.ringTimesMs, samples: run.samples } }));
    if (!result) return;
    this.boards = { ...this.boards, [run.challengeId]: result.leaderboard };
    const time = formatSeconds(result.timeMs, CONFIG.locale.current);
    if (!result.accepted) this.game.toasts.show({ kind: 'WARNING', title: this.T.rejected, body: this.T.rejectedBody });
    else this.game.toasts.show({ kind: 'REWARD', title: fmt(this.T.finished, { time }), body: result.rank ? fmt(this.T.rank, { rank: result.rank }) : '' });
    if (result.outcome) online.showOutcome(result.outcome);
  }

  /** Flying to the place of a DISCOVERY challenge reports it (once per session; the server says if it counts). */
  discover() {
    const { online, ctx } = this.game;
    const p = ctx.player.pos;
    for (const c of online.stores.world.get().challenges) {
      if (c.kind !== 'DISCOVERY' || this.tried.has(c.id)) continue;
      if (Math.hypot(c.position.x - p.x, c.position.y - p.y, c.position.z - p.z) > CONFIG.challenges.discoveryRadius) continue;
      this.tried.add(c.id);
      const sample = [0, p.x, p.y, p.z].map((v) => Math.round(v * 100) / 100);
      online.attempt(online.api.attempt({ id: c.id, timeMs: 0, proof: { token: '', ringTimesMs: [], samples: [sample, [MS / CHALLENGE_PROOF.sampleHz, ...sample.slice(1)]] } }))
        .then((result) => {
          if (result?.outcome) online.showOutcome(result.outcome);
        });
    }
  }

  /** The HUD's view of the run: { label, time, limit, rings, of, countdown } or null. */
  status() {
    const run = this.run;
    if (!run) return null;
    return {
      label: this.game.online.stores.world.get().pois.find((p) => p.refId === run.challengeId)?.label ?? '',
      clock: Math.max(0, run.clock), limit: run.challenge.timeLimitSec * MS, rings: run.next, of: run.challenge.rings.length,
      countdown: run.clock < 0 ? Math.ceil(-run.clock / MS) : 0,
    };
  }
}
