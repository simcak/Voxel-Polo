// @ts-check
// Token buckets for realtime messages: a bucket refills `rate` tokens a second and holds at most `capacity`.
import { MSG } from '../../src/net/protocol.js';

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

/**
 * The limit of realtime messages of one connection: a match's state and commands at the game's NET.stateRate,
 * anything else at realtime.otherHz (each rate times realtime.rateSlack for network jitter).
 * @param {number} stateRate
 * @param {{ rateSlack: number, burstSec: number, otherHz: number }} R
 */
export function messageLimiter(stateRate, R) {
  const bucket = (hz) => new TokenBucket(hz * R.rateSlack, Math.max(1, hz * R.rateSlack * R.burstSec));
  const limits = new WeakMap();
  return (conn, msg, now = Date.now()) => {
    let l = limits.get(conn);
    if (!l) {
      l = { state: bucket(stateRate), other: bucket(R.otherHz) };
      limits.set(conn, l);
    }
    return (msg.t === MSG.STATE || msg.t === MSG.CMD ? l.state : l.other).take(now);
  };
}
