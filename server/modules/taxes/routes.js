// @ts-check
import { ENDPOINTS } from '../../../shared/src/api.js';
import { ok } from '../../plugins/errors.js';

export default function taxRoutes(app, ctx) {
  const auth = { preHandler: app.authenticate };
  app.get(ENDPOINTS.taxes.path, auth, async (r) => ok(ctx.services.taxes.state(r.player)));
  app.post(ENDPOINTS.payTaxes.path, auth, async (r) => ok(ctx.services.taxes.pay(r.player)));
  app.post(ENDPOINTS.taxReturn.path, auth, async (r) => ok(ctx.services.taxes.taxReturn(r.player)));
}
