// @ts-check
import { z } from 'zod';
import { ENDPOINTS } from '../../../shared/src/api.js';
import { HUMANS_PER_TEAM, MATCH_MODES } from '../../../shared/src/constants.js';
import { ok } from '../../plugins/errors.js';
import { parse } from '../../lib/validate.js';

const settings = z.object({
  mode: z.enum(MATCH_MODES),
  arenaId: z.string(),
  pitchSize: z.string(),
  difficulty: z.string(),
  humansPerTeam: z.number().int().min(HUMANS_PER_TEAM.min).max(HUMANS_PER_TEAM.max),
});

export default function matchmakingRoutes(app, ctx) {
  const auth = { preHandler: app.authenticate };
  app.post(ENDPOINTS.matchmakingJoin.path, auth, async (r) => ok(ctx.services.matchmaking.join(r.player, parse(settings, r.body))));
  app.post(ENDPOINTS.matchmakingLeave.path, auth, async (r) => ok(ctx.services.matchmaking.leave(r.player)));
}
