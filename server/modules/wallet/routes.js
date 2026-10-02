// @ts-check
import { ENDPOINTS } from '../../../shared/src/api.js';
import { ok } from '../../plugins/errors.js';
import { createWalletRepository } from './repository.js';

export default function walletRoutes(app, ctx) {
  const repo = createWalletRepository(ctx.db, ctx.texts);
  const auth = { preHandler: app.authenticate };
  app.get(ENDPOINTS.wallet.path, auth, async (request) => ok(ctx.players.toWallet(request.player)));
  app.get(ENDPOINTS.transactions.path, auth, async (request) => ok(repo.transactions(request.player)));
}
