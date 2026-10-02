// @ts-check
// Guest auth: POST /auth/guest signs a JWT with the player id; `app.authenticate` (a preHandler) checks
// `Authorization: Bearer <token>` and loads request.player. Realtime checks the token of `hello` with verifyToken.
import jwt from '@fastify/jwt';
import { SERVER_CONFIG } from '../config.js';
import { AppError } from './errors.js';

export async function registerAuth(app, { secret, players }) {
  await app.register(jwt, { secret, sign: { expiresIn: SERVER_CONFIG.auth.tokenTtl } });
  app.decorateRequest('player', null);
  app.decorate('authenticate', async (request) => {
    let payload;
    try {
      payload = await request.jwtVerify();
    } catch {
      throw new AppError('UNAUTHORIZED');
    }
    request.player = players.get(payload.sub);
    if (!request.player) throw new AppError('UNAUTHORIZED');
  });
}

/** The player id of a token, or null. */
export function verifyToken(app, token) {
  try {
    return app.jwt.verify(String(token)).sub ?? null;
  } catch {
    return null;
  }
}
