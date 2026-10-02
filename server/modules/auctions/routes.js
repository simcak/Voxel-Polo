// @ts-check
import { z } from 'zod';
import { ENDPOINTS } from '../../../shared/src/api.js';
import { ok, AppError } from '../../plugins/errors.js';
import { parse } from '../../lib/validate.js';
import { isWorld } from '../../lib/worldGeometry.js';

const worldQuery = z.object({ worldId: z.string().optional() });
const params = z.object({ id: z.string() });
const bid = z.object({ amount: z.number().int().positive() });

export default function auctionRoutes(app, ctx) {
  const auth = { preHandler: app.authenticate };
  app.get(ENDPOINTS.auctions.path, auth, async (r) => {
    const { worldId } = parse(worldQuery, r.query);
    if (worldId && !isWorld(worldId)) throw new AppError('VALIDATION', `world ${worldId}`);
    return ok(ctx.services.auctions.list(worldId ?? null));
  });
  app.post(ENDPOINTS.bid.path, auth, async (r) => ok(ctx.services.auctions.bid(r.player, parse(params, r.params).id, parse(bid, r.body).amount)));
}
