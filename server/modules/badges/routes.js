// @ts-check
import { ENDPOINTS } from '../../../shared/src/api.js';
import { SERVER_CONFIG } from '../../config.js';
import { ok } from '../../plugins/errors.js';
import { localize } from '../../lib/text.js';

const B = SERVER_CONFIG.badges;
const META_LOCALE = 'en'; // wallets and the explorer show one language

export default function badgeRoutes(app, ctx) {
  const auth = { preHandler: app.authenticate };
  app.get(ENDPOINTS.badges.path, auth, async (r) => ok(ctx.services.badges.book(r.player)));
  app.post(ENDPOINTS.claimBadges.path, auth, async (r) => ok(ctx.services.badges.claim(r.player, r.body?.address)));
  app.get(ENDPOINTS.badgeTransaction.path, auth, async (r) => ok(await ctx.services.badges.transaction(r.player, /** @type {any} */ (r.params).badgeId)));
}

/** The address wallets fetch the metadata of a badge from (its mint points here). */
export const metaUrl = (env, id, ext) => `${env.PUBLIC_URL || B.publicUrl}${B.metaPath}/${id}.${ext}`;

/** A medal of the badge's colour with its symbol: the picture wallets and the explorer show. */
const medal = (def) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" shape-rendering="crispEdges">
<rect width="64" height="64" fill="#1b1f2e"/><circle cx="32" cy="30" r="22" fill="${def.color}" stroke="#f5efe0" stroke-width="3"/>
<text x="32" y="35" font-family="monospace" font-size="8" font-weight="bold" fill="#1b1f2e" text-anchor="middle">${def.symbol}</text>
<rect x="18" y="54" width="28" height="5" fill="#f5efe0"/></svg>`;

/**
 * The metadata of the badges for wallets and the explorer (Metaplex JSON standard): outside /api and without a token,
 * since wallets fetch it by the uri on the mint.
 */
export function registerBadgeMeta(app, ctx) {
  app.get(`${B.metaPath}/:file`, async (request, reply) => {
    const [id, ext] = String(/** @type {any} */ (request.params).file).split('.');
    const def = ctx.content.index.badge.get(id);
    if (!def || !['json', 'svg'].includes(ext)) return reply.status(404).send();
    if (ext === 'svg') return reply.type('image/svg+xml').send(medal(def));
    return {
      name: localize(def.name, META_LOCALE),
      symbol: def.symbol,
      description: localize(def.description, META_LOCALE),
      image: metaUrl(ctx.env, id, 'svg'),
      attributes: [{ trait_type: 'Game', value: 'SKYHOOP' }, { trait_type: 'Transferable', value: 'No' }],
    };
  });
}
