// @ts-check
import { ENDPOINTS } from '../../../shared/src/api.js';
import { ok, AppError } from '../../plugins/errors.js';
import { parse } from '../../lib/validate.js';
import { isWorld } from '../../lib/worldGeometry.js';
import * as S from './schemas.js';

export default function marketRoutes(app, ctx) {
  const auth = { preHandler: app.authenticate };
  const svc = () => ctx.services.market;
  app.get(ENDPOINTS.marketLocations.path, auth, async (r) => {
    const { worldId } = parse(S.worldQuery, r.query);
    if (worldId && !isWorld(worldId)) throw new AppError('VALIDATION', `world ${worldId}`);
    return ok(svc().locations(worldId, r.player.locale));
  });
  app.get(ENDPOINTS.locationOffers.path, auth, async (r) => ok(svc().offers(parse(S.params, r.params).id, r.player.locale)));
  app.post(ENDPOINTS.createOffer.path, auth, async (r) => ok(svc().create(r.player, parse(S.createOffer, r.body))));
  app.post(ENDPOINTS.buyOffer.path, auth, async (r) => ok(svc().buy(r.player, parse(S.params, r.params).id, parse(S.buy, r.body).qty ?? 1)));
  app.post(ENDPOINTS.rentScooter.path, auth, async (r) => ok(svc().rentScooter(r.player, parse(S.scooterParams, r.params).itemId, parse(S.rentScooter, r.body).hours)));
  app.post(ENDPOINTS.rentLocation.path, auth, async (r) => ok(svc().rent(r.player, parse(S.params, r.params).id)));
}
