// @ts-check
import { ENDPOINTS } from '../../../shared/src/api.js';
import { ok } from '../../plugins/errors.js';
import { parse } from '../../lib/validate.js';
import * as S from './schemas.js';

export default function inboxRoutes(app, ctx) {
  const auth = { preHandler: app.authenticate };
  app.get(ENDPOINTS.inbox.path, auth, async (r) => ok(ctx.services.inbox.list(r.player)));
  app.post(ENDPOINTS.inboxAction.path, auth, async (r) =>
    ok(await ctx.services.inbox.act(r.player, parse(S.params, r.params).id, parse(S.action, r.body))));
}
