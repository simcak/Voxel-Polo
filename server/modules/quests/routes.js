// @ts-check
import { z } from 'zod';
import { ENDPOINTS } from '../../../shared/src/api.js';
import { ok } from '../../plugins/errors.js';
import { parse } from '../../lib/validate.js';

const params = z.object({ id: z.string() });

export default function questRoutes(app, ctx) {
  const auth = { preHandler: app.authenticate };
  app.get(ENDPOINTS.quests.path, auth, async (r) => ok(ctx.services.quests.list(r.player)));
  app.post(ENDPOINTS.acceptQuest.path, auth, async (r) => ok(ctx.services.quests.accept(r.player, parse(params, r.params).id)));
}
