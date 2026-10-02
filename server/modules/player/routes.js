// @ts-check
import { ENDPOINTS } from '../../../shared/src/api.js';
import { ok } from '../../plugins/errors.js';
import { parse } from '../../lib/validate.js';
import * as S from './schemas.js';

export default function playerRoutes(app, ctx) {
  const { players, services } = ctx;
  const auth = { preHandler: app.authenticate };

  app.post(ENDPOINTS.guest.path, async (request) => {
    const body = parse(S.guestLogin, request.body);
    const row = services.player.create(body);
    request.player = row;
    return ok({ token: app.jwt.sign({ sub: row.id }), player: players.toPlayer(row) });
  });

  app.get(ENDPOINTS.me.path, auth, async (request) => ok(players.toPlayer(request.player)));

  app.patch(ENDPOINTS.patchMe.path, auth, async (request) => {
    const { locale } = parse(S.patchMe, request.body);
    return ok(players.toPlayer(services.player.setLocale(request.player, locale)));
  });
}
