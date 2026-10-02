// @ts-check
// Wires the services of the server into one context (the order follows their dependencies).
import { SERVER_CONFIG } from './config.js';
import { createLedger } from './economy/ledger.js';
import { createInventory } from './modules/crafting/inventory.js';
import { createPlayerService } from './modules/player/service.js';
import { fill, localize } from './lib/text.js';

const P = SERVER_CONFIG.player;

export function wireServices(ctx, { rnd = Math.random } = {}) {
  ctx.describe = (key, locale, values) => fill(localize(ctx.texts.transactions[key], locale), values);
  ctx.ledger = createLedger(ctx);
  ctx.inventory = createInventory(ctx.db);
  ctx.services.player = createPlayerService(ctx, rnd);

  // A new player: the starting capital and the starting items.
  ctx.onPlayerCreated.push((playerId) => {
    const { locale } = ctx.players.get(playerId);
    ctx.ledger.apply(playerId, { amount: P.startingCoins, reasonCode: 'STARTING_BALANCE', description: ctx.describe('STARTING_BALANCE', locale) });
    for (const { itemId, qty } of P.startingInventory) ctx.inventory.add(playerId, itemId, qty);
  });
}
