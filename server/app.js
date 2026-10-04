// @ts-check
// The server: Fastify (REST under /api) and the realtime websocket on one port, the game page at `/` (with the meta
// tag that tells it a server is behind it) and the clock of the worlds and the matches of their arenas.
import Fastify, { LogController } from 'fastify';
import cors from '@fastify/cors';
import { randomBytes } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { existsSync, readFileSync } from 'node:fs';
import { API_PREFIX } from '../shared/src/api.js';
import { SERVER_CONFIG } from './config.js';
import { openDb } from './db/db.js';
import { seed } from './db/seed.js';
import { createClock } from './lib/clock.js';
import { loadContent } from './content/loader.js';
import { registerErrors, ok } from './plugins/errors.js';
import { registerAuth } from './plugins/auth.js';
import { registerRateLimit } from './plugins/rateLimit.js';
import { createHub } from './realtime/hub.js';
import { registerWorld } from './realtime/world.js';
import { startJobs } from './jobs/index.js';
import { createPlayerRepository } from './modules/player/repository.js';
import { wireServices } from './services.js';
import playerRoutes from './modules/player/routes.js';
import walletRoutes from './modules/wallet/routes.js';
import dialogueRoutes from './modules/dialogues/routes.js';
import inboxRoutes from './modules/inbox/routes.js';
import questRoutes from './modules/quests/routes.js';
import taxRoutes from './modules/taxes/routes.js';
import loanRoutes from './modules/loans/routes.js';
import marketRoutes from './modules/market/routes.js';
import auctionRoutes from './modules/auctions/routes.js';
import businessRoutes from './modules/businesses/routes.js';
import cryptoRoutes from './modules/crypto/routes.js';
import craftingRoutes from './modules/crafting/routes.js';
import challengeRoutes from './modules/challenges/routes.js';
import mapRoutes from './modules/map/routes.js';
import badgeRoutes, { registerBadgeMeta } from './modules/badges/routes.js';
import { registerVerifyPage } from './modules/badges/verifyPage.js';
import { chainOf } from './chain/index.js';
import { ROOT, fromRoot } from './lib/paths.js';

/** Every REST module (each registers its routes from ENDPOINTS). */
const ROUTES = [
  playerRoutes, walletRoutes, questRoutes, dialogueRoutes, inboxRoutes, taxRoutes, loanRoutes, marketRoutes, auctionRoutes,
  businessRoutes, cryptoRoutes, craftingRoutes, challengeRoutes, mapRoutes, badgeRoutes,
];

export { ROOT };
const C = SERVER_CONFIG;
const MS = 1000;


/**
 * Builds the whole server without listening.
 * @param {{ dbPath?: string, env?: Record<string, string | undefined>, logger?: boolean | object, jobs?: boolean,
 *   clock?: ReturnType<typeof createClock>, rnd?: () => number, chain?: any }} [options]
 *   chain: where badges are minted (tests pass a fake one; by default chain/index.js decides)
 */
export async function createServer(options = {}) {
  const env = options.env ?? process.env;
  const clock = options.clock ?? createClock();
  const db = openDb(options.dbPath ?? fromRoot(env.DB_PATH || C.env.dbPath));
  const content = loadContent();
  const app = Fastify({
    logger: options.logger ?? { level: C.server.logLevel },
    logController: new LogController({ disableRequestLogging: !C.server.logRequests }),
    bodyLimit: C.server.bodyLimitBytes,
  });

  const ctx = {
    db,
    clock,
    content,
    texts: content.texts,
    env,
    log: app.log,
    players: createPlayerRepository(db),
    services: /** @type {Record<string, any>} */ ({}),
    /** Events between the modules (synchronous): player:created, scenario:finished, … */
    bus: new EventEmitter(),
    hub: /** @type {any} */ (null),
    /** Where badges are minted (chain/index.js). */
    chain: options.chain ?? await chainOf(env, app.log),
    /** A realtime message to one player, sent once the current database transaction is over. */
    notify: (playerId, t, payload) => queueMicrotask(() => ctx.hub?.sendToPlayer(playerId, t, payload)),
  };
  ctx.chain.attach?.(ctx); // the sample chain answers from what was minted
  wireServices(ctx, { rnd: options.rnd });
  seed(ctx);

  registerErrors(app, ctx);
  await app.register(cors, { origin: env.CORS_ORIGIN || C.env.corsOrigin });
  let secret = env.JWT_SECRET;
  if (!secret) {
    secret = randomBytes(C.env.jwtSecretBytes).toString('hex');
    app.log.warn('JWT_SECRET is not set (server/.env): guest tokens last only until the server stops.');
  }
  await registerAuth(app, { secret, players: ctx.players });

  // The game: the page learns that a server is behind it from the meta tag.
  const page = fromRoot(C.server.page);
  app.get('/', async (request, reply) => {
    if (!existsSync(page)) return reply.status(404).type('text/plain').send('dist/skyhoop.html is missing: run `npm run build`.');
    const html = readFileSync(page, 'utf8').replace('<head>', `<head>${C.server.lanMetaTag}`);
    return reply.header('cache-control', 'no-store').type('text/html; charset=utf-8').send(html);
  });
  registerBadgeMeta(app, ctx);
  registerVerifyPage(app, ctx);

  await app.register(async (api) => {
    registerRateLimit(api);
    api.get('/health', async () => ok({ status: 'ok', time: clock.iso() }));
    for (const routes of ROUTES) await routes(api, ctx);
  }, { prefix: API_PREFIX });

  await app.ready();
  ctx.hub = createHub(app);
  registerWorld(ctx.hub, ctx, app);

  let timer = null;
  let stopJobs = () => {};
  return {
    app,
    ctx,
    /** Starts listening and the clock of the worlds. */
    async listen(port = Number(env.PORT) || C.server.port, host = C.server.host) {
      await app.listen({ port, host });
      if (options.jobs !== false) stopJobs = startJobs(ctx);
      let last = performance.now();
      timer = setInterval(() => {
        const now = performance.now();
        ctx.hub.tick((now - last) / MS);
        last = now;
      }, MS / C.server.tickHz);
      return app.server.address();
    },
    async close() {
      clearInterval(timer);
      stopJobs();
      ctx.hub.close();
      await app.close();
      db.close();
    },
  };
}
