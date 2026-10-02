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
