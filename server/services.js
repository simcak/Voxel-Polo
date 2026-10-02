// @ts-check
// Wires the services of the server into one context (the order follows their dependencies).
import { SERVER_CONFIG } from './config.js';
import { createLedger } from './economy/ledger.js';
import { createOutcomes } from './economy/outcome.js';
import { taxIncome } from './economy/pricing.js';
import { createEngine } from './dialogue/engine.js';
import { ScriptedProvider } from './dialogue/ScriptedProvider.js';
import { createDialogueService } from './modules/dialogues/service.js';
import { createInboxService } from './modules/inbox/service.js';
import { createQuestService } from './modules/quests/service.js';
import { createInventory } from './modules/crafting/inventory.js';
import { createPlayerService } from './modules/player/service.js';
import { fill, localize } from './lib/text.js';

const P = SERVER_CONFIG.player;

export function wireServices(ctx, { rnd = Math.random } = {}) {
  ctx.describe = (key, locale, values) => fill(localize(ctx.texts.transactions[key], locale), values);
  ctx.ledger = createLedger(ctx);
  ctx.inventory = createInventory(ctx.db);
  ctx.services.player = createPlayerService(ctx, rnd);

  /** Taxed income: the tax is withheld at once (a transaction with gross, tax and net). */
  ctx.payIncome = (playerId, { gross, reasonCode, description }) => {
    const { tax, net } = taxIncome(gross);
    const transaction = ctx.ledger.apply(playerId, { amount: net, reasonCode, grossAmount: gross, taxAmount: tax, netAmount: net, description });
    return { transaction, gross, tax, net };
  };
  ctx.outcomes = createOutcomes(ctx);
  ctx.engine = createEngine({ provider: ctx.provider ?? new ScriptedProvider(), clock: ctx.clock });
  ctx.dialogueGates = [];
  ctx.services.dialogues = createDialogueService(ctx);
  ctx.services.inbox = createInboxService(ctx);
  ctx.services.quests = createQuestService(ctx);

  // A new player: the starting capital and the starting items.
  ctx.bus.on('player:created', (playerId) => {
    const { locale } = ctx.players.get(playerId);
    ctx.ledger.apply(playerId, { amount: P.startingCoins, reasonCode: 'STARTING_BALANCE', description: ctx.describe('STARTING_BALANCE', locale) });
    for (const { itemId, qty } of P.startingInventory) ctx.inventory.add(playerId, itemId, qty);
  });
}
