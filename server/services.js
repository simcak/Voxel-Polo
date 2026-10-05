// @ts-check
// Wires the services of the server into one context (the order follows their dependencies).
import { SERVER_CONFIG } from './config.js';
import { createLedger, wordText } from './economy/ledger.js';
import { createOutcomes } from './economy/outcome.js';
import { createEngine } from './dialogue/engine.js';
import { ScriptedProvider } from './dialogue/ScriptedProvider.js';
import { OllamaProvider } from './dialogue/OllamaProvider.js';
import { ResilientProvider } from './dialogue/ResilientProvider.js';
import { createDialogueService } from './modules/dialogues/service.js';
import { createInboxService } from './modules/inbox/service.js';
import { createQuestService } from './modules/quests/service.js';
import { createTaxService } from './modules/taxes/service.js';
import { createLoanService } from './modules/loans/service.js';
import { createMarketService } from './modules/market/service.js';
import { createAuctionService } from './modules/auctions/service.js';
import { createBusinessService } from './modules/businesses/service.js';
import { createCryptoService } from './modules/crypto/service.js';
import { createCraftingService } from './modules/crafting/service.js';
import { createChallengeService } from './modules/challenges/service.js';
import { createMapService } from './modules/map/service.js';
import { createBadgeService } from './modules/badges/service.js';
import { createInventory } from './modules/crafting/inventory.js';
import { createPlayerService } from './modules/player/service.js';
import { createPrizes } from './economy/prizes.js';
import { localize } from './lib/text.js';

const P = SERVER_CONFIG.player;

/** The DialogueProvider of SLM_PROVIDER: scripted (default), or ollama with the scripted dialogue behind it. */
function providerOf(ctx) {
  const scripted = new ScriptedProvider();
  if ((ctx.env.SLM_PROVIDER || SERVER_CONFIG.env.slmProvider) !== 'ollama') return scripted;
  const ollama = new OllamaProvider({
    url: ctx.env.OLLAMA_URL || SERVER_CONFIG.env.ollamaUrl, model: ctx.env.OLLAMA_MODEL || SERVER_CONFIG.env.ollamaModel, texts: ctx.texts,
  });
  return new ResilientProvider(ollama, scripted, { texts: ctx.texts, log: ctx.log });
}

export function wireServices(ctx, { rnd = Math.random } = {}) {
  /**
   * A ledger text (a key of texts.transactions or a localized content text): worded in `locale` now and again in the
   * language of whoever reads it later.
   */
  ctx.describe = (template, locale, values = {}) => ({ template, values, text: wordText(ctx.texts, template, locale, values) });
  ctx.ledger = createLedger(ctx);
  ctx.inventory = createInventory(ctx.db);
  /** @returns {import('../shared/src/types.js').ItemRef} */
  ctx.itemRef = (itemId, locale) => {
    const item = ctx.content.index.item.get(itemId);
    /** @type {import('../shared/src/types.js').ItemRef} */
    const ref = { itemId, kind: item.kind, name: localize(item.name, locale) };
    if (item.skinId) ref.skinId = item.skinId;
    return ref;
  };
  ctx.services.player = createPlayerService(ctx, rnd);

  // Shared by the modules: decisions explained and paid, the scenario engine and its gates.
  ctx.outcomes = createOutcomes(ctx);
  ctx.engine = createEngine({ provider: ctx.provider ?? providerOf(ctx), clock: ctx.clock });
  ctx.dialogueGates = [];
  ctx.services.taxes = createTaxService(ctx);
  /** Taxed income: withheld at once, or a tax liability on the business path (taxes service). */
  ctx.payIncome = ctx.services.taxes.payIncome;

  ctx.services.dialogues = createDialogueService(ctx);
  ctx.services.inbox = createInboxService(ctx, rnd);
  ctx.services.quests = createQuestService(ctx);
  ctx.services.loans = createLoanService(ctx);
  ctx.services.market = createMarketService(ctx);
  ctx.services.auctions = createAuctionService(ctx);
  ctx.services.businesses = createBusinessService(ctx);
  ctx.services.crypto = createCryptoService(ctx, rnd);
  ctx.services.crafting = createCraftingService(ctx);
  ctx.services.challenges = createChallengeService(ctx);
  ctx.services.map = createMapService(ctx);
  ctx.services.badges = createBadgeService(ctx);
  /** The prizes of the matches of the arenas (realtime/ArenaHost.js). */
  ctx.payPrizes = createPrizes(ctx);

  // A new player: the starting capital and the starting items.
  ctx.bus.on('player:created', (playerId) => {
    const { locale } = ctx.players.get(playerId);
    ctx.ledger.apply(playerId, { amount: P.startingCoins, reasonCode: 'STARTING_BALANCE', description: ctx.describe('STARTING_BALANCE', locale) });
    for (const { itemId, qty } of P.startingInventory) ctx.inventory.add(playerId, itemId, qty);
  });
}
