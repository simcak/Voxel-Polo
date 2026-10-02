// @ts-check
import { z } from 'zod';
import { ENDPOINTS } from '../../../shared/src/api.js';
import { ok, AppError } from '../../plugins/errors.js';
import { parse } from '../../lib/validate.js';
import { isWorld } from '../../lib/worldGeometry.js';

const worldQuery = z.object({ worldId: z.string().optional() });

export default function mapRoutes(app, ctx) {
  app.get(ENDPOINTS.pois.path, { preHandler: app.authenticate }, async (r) => {
    const { worldId } = parse(worldQuery, r.query);
    if (worldId && !isWorld(worldId)) throw new AppError('VALIDATION', `world ${worldId}`);
    return ok(ctx.services.map.pois(worldId, r.player.locale));
  });
}
