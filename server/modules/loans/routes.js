// @ts-check
import { z } from 'zod';
import { ENDPOINTS } from '../../../shared/src/api.js';
import { ok } from '../../plugins/errors.js';
import { parse } from '../../lib/validate.js';

const offersQuery = z.object({ amount: z.coerce.number().int().positive() });
const take = z.object({ offerId: z.string() });
const params = z.object({ id: z.string() });
const repay = z.object({ amount: z.number().int().positive().optional() });

export default function loanRoutes(app, ctx) {
  const auth = { preHandler: app.authenticate };
  const svc = () => ctx.services.loans;
  app.get(ENDPOINTS.loanOffers.path, auth, async (r) => ok(svc().offers(r.player, parse(offersQuery, r.query).amount)));
  app.post(ENDPOINTS.takeLoan.path, auth, async (r) => ok(svc().take(r.player, parse(take, r.body).offerId)));
  app.get(ENDPOINTS.loans.path, auth, async (r) => ok(svc().list(r.player)));
  app.post(ENDPOINTS.repayLoan.path, auth, async (r) => ok(svc().repay(r.player, parse(params, r.params).id, parse(repay, r.body).amount)));
}
