// @ts-check
// Places on the map (key M): the places of the content (shops, crafting, banks, NPCs, quests, the arena), the open
// auctions of buildings as they are now, and LOGIC puzzles at today's place.
import { fill, localize } from '../../lib/text.js';

/** @typedef {import('../../../shared/src/types.js').MapPoi} MapPoi */

export function createMapService(ctx) {
  const { content, texts } = ctx;

  return {
    /** @returns {MapPoi[]} */
    pois(worldId, locale) {
      const challenges = new Map(ctx.services.challenges.list(worldId).map((c) => [c.id, c]));
      const poi = (p, position = p.position) => {
        /** @type {MapPoi} */
        const out = { id: p.id, worldId: p.worldId, kind: p.kind, label: localize(p.label, locale), position };
        if (p.refId) out.refId = p.refId;
        return out;
      };
      const fixed = content.pois
        .filter((p) => p.kind !== 'AUCTION' && (!worldId || p.worldId === worldId))
        .map((p) => (p.kind === 'LOGIC' && challenges.has(p.refId) ? poi(p, challenges.get(p.refId).position) : poi(p)));
      const auctions = ctx.services.auctions.list(worldId ?? null).map((a) => ({
        id: `poi-${a.id}`, worldId: a.worldId, kind: 'AUCTION', label: fill(localize(texts.map.auction, locale), { tier: a.districtTier }),
        position: a.position, refId: a.id,
      }));
      return [...fixed, ...auctions];
    },
  };
}
