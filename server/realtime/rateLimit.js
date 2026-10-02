// @ts-check
// Token buckets: realtime messages (REALTIME rates) and REST requests. A bucket refills `rate` tokens a second and
// holds at most `capacity`.

export class TokenBucket {
  constructor(rate, capacity, now = Date.now()) {
    this.rate = rate;
    this.capacity = capacity;
    this.tokens = capacity;
    this.at = now;
  }

  /** Takes one token; false when the bucket is empty (drop the message). */
  take(now = Date.now()) {
    this.tokens = Math.min(this.capacity, this.tokens + ((now - this.at) / 1000) * this.rate);
    this.at = now;
    if (this.tokens < 1) return false;
    this.tokens -= 1;
    return true;
  }
}

/** A cooldown: one event per `seconds`. */
export class Cooldown {
  constructor(seconds) {
    this.ms = seconds * 1000;
    this.last = -Infinity;
  }

  take(now = Date.now()) {
    if (now - this.last < this.ms) return false;
    this.last = now;
    return true;
  }
}

/**
 * The limit of realtime messages of one connection: player:move at REALTIME.moveHz, emote:send once per
 * REALTIME.emoteCooldownSec, the match state at the game's NET.stateRate, anything else at realtime.otherHz
 * (each rate times realtime.rateSlack for network jitter).
 * @param {{ moveHz: number, emoteCooldownSec: number }} realtime  REALTIME of the contract
 * @param {number} stateRate
 * @param {{ rateSlack: number, burstSec: number, otherHz: number }} R
 */
export function messageLimiter(realtime, stateRate, R) {
  const bucket = (hz) => new TokenBucket(hz * R.rateSlack, Math.max(1, hz * R.rateSlack * R.burstSec));
  const limits = new WeakMap();
  return (conn, msg, now = Date.now()) => {
    let l = limits.get(conn);
    if (!l) {
      l = { move: bucket(realtime.moveHz), state: bucket(stateRate), other: bucket(R.otherHz), emote: new Cooldown(realtime.emoteCooldownSec) };
      limits.set(conn, l);
    }
    if (msg.t === 'player:move') return l.move.take(now);
    if (msg.t === 'state' || msg.t === 'cmd') return l.state.take(now);
    if (msg.t === 'emote:send') return l.emote.take(now);
    return l.other.take(now);
  };
}
