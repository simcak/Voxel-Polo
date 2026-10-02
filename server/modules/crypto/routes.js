// @ts-check
import { z } from 'zod';
import { ENDPOINTS } from '../../../shared/src/api.js';
import { CRYPTO_SIDES } from '../../../shared/src/constants.js';
import { SERVER_CONFIG } from '../../config.js';
import { ok } from '../../plugins/errors.js';
import { parse } from '../../lib/validate.js';

const trade = z.object({ assetId: z.string(), side: z.enum(CRYPTO_SIDES), qty: z.number().positive().max(SERVER_CONFIG.crypto.maxQty) });

export default function cryptoRoutes(app, ctx) {
  const auth = { preHandler: app.authenticate };
  app.get(ENDPOINTS.cryptoAssets.path, auth, async (r) => ok(ctx.services.crypto.market(r.player)));
  app.post(ENDPOINTS.cryptoTrade.path, auth, async (r) => ok(ctx.services.crypto.trade(r.player, parse(trade, r.body))));
}
