// @ts-check
// Crafting: recipes by the specialization of a market place, items from the content (skin items carry a SKIN_ID).
// A player crafts where they rent a place of that specialization, or at an official branch of the game with it.
// Equipping a skin sets Player.skinId; while NO_SKINS (unpaid taxes) nobody sees it, and it cannot be changed.
import { SERVER_CONFIG } from '../../config.js';
import { AppError } from '../../plugins/errors.js';
import { localize } from '../../lib/text.js';
import { DEFAULT_SKIN } from '../../realtime/WorldHost.js';

/** @typedef {import('../../../shared/src/types.js').Recipe} Recipe */
/** @typedef {import('../../../shared/src/types.js').InventoryItem} InventoryItem */

const CR = SERVER_CONFIG.crafting;

export function createCraftingService(ctx) {
  const { db, content, ledger, inventory, players, outcomes, bus } = ctx;

  /** @returns {Recipe} */
  const recipe = (r, locale) => ({
    id: r.id, output: ctx.itemRef(r.outputItemId, locale), inputs: r.inputs, cost: r.cost, locationSpecialization: r.locationSpecialization,
  });
  /** @returns {InventoryItem} */
  const item = (itemId, qty, locale) => ({ item: ctx.itemRef(itemId, locale), qty });

  /** Where the player may craft a specialization. */
  function workshopFor(player, specialization) {
    const places = content.shops.filter((s) => s.specialization === specialization);
    if (CR.officialBranchesOpen && places.some((s) => s.isOfficialBranch)) return true;
    return !CR.requiresRental || places.some((s) => ctx.services.market.rentalActive(player.id, s.id));
  }

  return {
    recipes(locationId, locale) {
      let list = content.recipes;
      if (locationId) {
        const shop = content.index.shop.get(locationId);
        if (!shop) throw new AppError('NOT_FOUND', `location ${locationId}`);
        list = list.filter((r) => r.locationSpecialization === shop.specialization);
      }
      return list.map((r) => recipe(r, locale));
    },

    craft(player, recipeId) {
      const r = content.index.recipe.get(recipeId);
      if (!r) throw new AppError('NOT_FOUND', `recipe ${recipeId}`);
      if (!workshopFor(player, r.locationSpecialization)) throw new AppError('CONFLICT', 'rent a place of this specialization');
      const output = content.index.item.get(r.outputItemId).name;
      const name = localize(output, player.locale);
      const transaction = db.transaction(() => {
        for (const input of r.inputs) inventory.take(player.id, input.itemId, input.qty);
        inventory.add(player.id, r.outputItemId, 1);
        return ledger.apply(player.id, { amount: -r.cost, reasonCode: 'CRAFTING', description: ctx.describe('CRAFTING', player.locale, { item: output }) });
      })();
      return {
        item: item(r.outputItemId, inventory.qty(player.id, r.outputItemId), player.locale),
        transaction,
        outcome: outcomes.lesson('craft', player.locale, { coinsDelta: -r.cost }, { item: name, cost: r.cost }),
      };
    },

    inventory: (player) => inventory.list(player.id).map((row) => item(row.item_id, row.qty, player.locale)),

    /** A skin item of the inventory, or null for the DEFAULT look. */
    equip(player, itemId) {
      const it = itemId === null ? null : content.index.item.get(itemId);
      if (itemId !== null && !it?.skinId) throw new AppError('VALIDATION', 'not a skin');
      if (itemId !== null && inventory.qty(player.id, itemId) < 1) throw new AppError('NOT_FOUND', `no ${itemId} in the inventory`);
      if (players.restrictions(players.get(player.id)).includes('NO_SKINS')) throw new AppError('RESTRICTED');
      players.setSkin(player.id, it?.skinId ?? DEFAULT_SKIN);
      bus.emit('skin:changed', { playerId: player.id });
      return players.toPlayer(players.get(player.id));
    },
  };
}
