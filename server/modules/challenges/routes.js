// @ts-check
import { z } from 'zod';
import { ENDPOINTS } from '../../../shared/src/api.js';
import { SERVER_CONFIG } from '../../config.js';
import { ok, AppError } from '../../plugins/errors.js';
import { parse } from '../../lib/validate.js';
import { isWorld } from '../../lib/worldGeometry.js';

const SAMPLE = 4; // [ms, x, y, z]
const CH = SERVER_CONFIG.challenges;
const worldQuery = z.object({ worldId: z.string().optional() });
const params = z.object({ id: z.string() });
const boardParams = z.object({ challengeId: z.string() });
const attempt = z.object({
  timeMs: z.number().positive(),
  proof: z.object({
    token: z.string(),
    ringTimesMs: z.array(z.number()).max(CH.maxRings),
    samples: z.array(z.array(z.number()).length(SAMPLE)).max(CH.maxSamples),
  }),
});

export default function challengeRoutes(app, ctx) {
  const auth = { preHandler: app.authenticate };
  const svc = () => ctx.services.challenges;
  app.get(ENDPOINTS.challenges.path, auth, async (r) => {
    const { worldId } = parse(worldQuery, r.query);
    if (worldId && !isWorld(worldId)) throw new AppError('VALIDATION', `world ${worldId}`);
    return ok(svc().list(worldId, r.player.locale));
  });
  app.post(ENDPOINTS.attempt.path, auth, async (r) => ok(svc().attempt(r.player, parse(params, r.params).id, parse(attempt, r.body))));
  app.get(ENDPOINTS.leaderboard.path, auth, async (r) => ok(svc().leaderboard(parse(boardParams, r.params).challengeId)));
}
