// @ts-check
// REST rate limit per player (or address before sign-in): RATE_LIMITED beyond config.rateLimit.
import { SERVER_CONFIG } from '../config.js';
import { TokenBucket } from '../realtime/rateLimit.js';
import { AppError } from './errors.js';

const L = SERVER_CONFIG.rateLimit;

export function registerRateLimit(app) {
  const buckets = new Map();
  app.addHook('preHandler', async (request) => {
    if (!request.url.startsWith('/api')) return;
    const key = request.player?.id ?? request.ip;
    let bucket = buckets.get(key);
    if (!bucket) buckets.set(key, (bucket = new TokenBucket(L.maxRequests / L.windowSec, L.maxRequests)));
    if (!bucket.take()) throw new AppError('RATE_LIMITED');
  });
}
