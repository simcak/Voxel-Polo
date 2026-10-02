// @ts-check
import { z } from 'zod';
import { ENDPOINTS } from '../../../shared/src/api.js';
import { ok } from '../../plugins/errors.js';
import { parse } from '../../lib/validate.js';

const params = z.object({ id: z.string() });
const idea = z.object({ ideaId: z.string() });

export default function businessRoutes(app, ctx) {
  const auth = { preHandler: app.authenticate };
  const svc = () => ctx.services.businesses;
  app.get(ENDPOINTS.businesses.path, auth, async (r) => ok(svc().list(r.player)));
  app.get(ENDPOINTS.businessIdeas.path, auth, async (r) => ok(svc().ideas(r.player.locale)));
  // CONTRACT-REQUEST: docs/contract-requests/backend-business-idea.md (the contract has no endpoint to pick an idea)
  app.post('/businesses/:id/idea', auth, async (r) => ok(svc().chooseIdea(r.player, parse(params, r.params).id, parse(idea, r.body).ideaId)));
}
