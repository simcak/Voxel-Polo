// @ts-check
// REST endpoints of the server (docs/CLAUDE.md §6.3). Prefix `/api`, JSON bodies, every response is an ApiResponse
// (types.js). Auth: `Authorization: Bearer <token>` from POST /auth/guest (all endpoints except that one need it).
// Paths use `:name` for parameters; query parameters are listed in `query`.
//
// Every endpoint that changes coins answers with the DecisionOutcome that explains it, and the server pushes
// wallet:updated over the realtime connection as well.

/**
 * @import {
 *   Player, Locale, Wallet, Transaction, Quest, DialogueSession, InboxMessage, InboxAction, DecisionOutcome,
 *   LoanOffer, Loan, TaxState, ShopLocation, MarketOffer, Rental, ScooterRental, Auction, Business, BusinessIdea, CryptoAsset,
 *   CryptoHolding, CryptoSide, Recipe, InventoryItem, Challenge, ChallengeProof, LeaderboardEntry, MapPoi, Badge, BadgeDef,
 *   BadgeTransaction
 * } from './types.js'
 */

// ---- Request bodies and responses -------------------------------------------------------------------------------

/** @typedef {{ nickname: string, locale: Locale }} GuestLoginRequest */
/** @typedef {{ token: string, player: Player }} GuestLoginResponse */
/** @typedef {{ locale: Locale }} PatchMeRequest */

/** Start a dialogue with an NPC (its current scenario) or a given scenario. */
/** @typedef {{ npcId?: string, scenarioId?: string }} StartDialogueRequest */
/** @typedef {{ choiceId: string }} DialogueChoiceRequest */
/** Free text of the player; checked by detectRealData (REAL_DATA_BLOCKED). */
/** @typedef {{ text: string }} DialogueMessageRequest */

/**
 * payload: e.g. the text of a reply or the card number given to a scammer (checked by detectRealData).
 * On a message with a dialogueId, REPORT and IGNORE end that dialogue: the answer is its outcome.
 */
/** @typedef {{ action: InboxAction, payload?: string }} InboxActionRequest */

/** @typedef {{ offerId: string }} TakeLoanRequest */
/** @typedef {{ loan: Loan, outcome: DecisionOutcome }} LoanResult */
/** amount: how much to repay, the next installment when left out. */
/** @typedef {{ amount?: number }} RepayLoanRequest */

/** @typedef {{ taxes: TaxState, outcome: DecisionOutcome }} TaxResult */

/** @typedef {{ locationId: string, itemId: string, qty: number, basePrice: number }} CreateOfferRequest */
/** @typedef {{ qty?: number }} BuyOfferRequest */
/** @typedef {{ offer: MarketOffer, transaction: Transaction, outcome: DecisionOutcome }} BuyResult */
/** @typedef {{ rental: Rental, outcome: DecisionOutcome }} RentResult */
/** hours: 1 … SCOOTER_RENTAL.maxHours. The price is a service with VAT (PriceBreakdown on the server). */
/** @typedef {{ hours: number }} RentScooterRequest */
/** @typedef {{ rental: ScooterRental, outcome: DecisionOutcome }} ScooterRentalResult */

/** @typedef {{ amount: number }} BidRequest */
/** The owner picks the idea of a business once and pays its startCost (BUSINESS_FEES). */
/** @typedef {{ ideaId: string }} ChooseIdeaRequest */
/** @typedef {{ business: Business, outcome: DecisionOutcome }} BusinessIdeaResult */

/** @typedef {{ assets: CryptoAsset[], holdings: CryptoHolding[] }} CryptoMarket */
/** @typedef {{ assetId: string, side: CryptoSide, qty: number }} CryptoTradeRequest */
/** @typedef {{ holding: CryptoHolding, transaction: Transaction, outcome: DecisionOutcome }} CryptoTradeResult */

/** @typedef {{ recipeId: string }} CraftRequest */
/** @typedef {{ item: InventoryItem, transaction: Transaction, outcome: DecisionOutcome }} CraftResult */
/** itemId: a SKIN item of the inventory, or null for the DEFAULT look. RESTRICTED while NO_SKINS. */
/** @typedef {{ itemId: string | null }} EquipRequest */

/** @typedef {{ timeMs: number, proof: ChallengeProof }} AttemptRequest */
/**
 * accepted: the proof held up. The reward is taxed income (transaction + outcome) on the first success.
 * @typedef {{ accepted: boolean, timeMs: number, rank?: number, transaction?: Transaction, outcome?: DecisionOutcome, leaderboard: LeaderboardEntry[] }} AttemptResult
 */

/**
 * Every badge there is and those the player earned. `verifyUrl`: the page that checks an address's badges on Solana
 * itself (append `?address=…&lang=…`), when the server has a chain; relative to the server's address unless PUBLIC_URL is set.
 * `sample`: the chain is the sample one (made-up signatures and addresses the real explorer does not know).
 * @typedef {{ defs: BadgeDef[], earned: Badge[], verifyUrl?: string, sample?: boolean }} BadgeBook
 */
/**
 * A copy of every minted badge to a Solana address of a parent or teacher (isSolanaAddress). The badges are
 * non-transferable, so a copy is minted there; the answer is the book with `claimedTo` set.
 * @typedef {{ address: string }} ClaimBadgesRequest
 */

// ---- The endpoints -----------------------------------------------------------------------------------------------

/**
 * @typedef {'GET' | 'POST' | 'PATCH'} HttpMethod
 * @typedef {{ method: HttpMethod, path: string, query?: string[] }} Endpoint
 */

/**
 * Every endpoint by name. Request → response types (in the order of §6.3):
 *   guest: GuestLoginRequest → GuestLoginResponse · me: → Player · patchMe: PatchMeRequest → Player
 *   wallet: → Wallet · transactions: → Transaction[]
 *   quests: → Quest[] · acceptQuest: → Quest
 *   startDialogue: StartDialogueRequest → DialogueSession · dialogue: → DialogueSession
 *   dialogueChoice: DialogueChoiceRequest → DialogueSession · dialogueMessage: DialogueMessageRequest → DialogueSession
 *     (a FINISHED session carries its outcome)
 *   inbox: → InboxMessage[] · inboxAction: InboxActionRequest → DecisionOutcome
 *   loanOffers (?amount): → LoanOffer[] · takeLoan: TakeLoanRequest → LoanResult · loans: → Loan[]
 *   repayLoan: RepayLoanRequest → LoanResult
 *   taxes: → TaxState · payTaxes: → TaxResult · taxReturn: → TaxResult
 *   marketLocations (?worldId): → ShopLocation[] · locationOffers: → MarketOffer[]
 *   createOffer: CreateOfferRequest → MarketOffer · buyOffer: BuyOfferRequest → BuyResult
 *   rentScooter: RentScooterRequest → ScooterRentalResult
 *   rentLocation: → RentResult · auctions (?worldId): → Auction[] · bid: BidRequest → Auction
 *   businesses: → Business[] · businessIdeas: → BusinessIdea[] · chooseIdea: ChooseIdeaRequest → BusinessIdeaResult
 *   cryptoAssets: → CryptoMarket · cryptoTrade: CryptoTradeRequest → CryptoTradeResult
 *   recipes (?locationId): → Recipe[] · craft: CraftRequest → CraftResult · inventory: → InventoryItem[]
 *   equip: EquipRequest → Player
 *   challenges (?worldId): → Challenge[] · attempt: AttemptRequest → AttemptResult
 *   leaderboard: → LeaderboardEntry[]
 *   pois (?worldId): → MapPoi[]
 *   badges: → BadgeBook · claimBadges: ClaimBadgesRequest → BadgeBook
 *   badgeTransaction: → BadgeTransaction (NOT_FOUND until the badge is MINTED)
 * (Matches of the arena go over the realtime connection: arena:join, arena:state, events.js.)
 */
export const ENDPOINTS = Object.freeze({
  guest: { method: 'POST', path: '/auth/guest' },
  me: { method: 'GET', path: '/me' },
  patchMe: { method: 'PATCH', path: '/me' },

  wallet: { method: 'GET', path: '/wallet' },
  transactions: { method: 'GET', path: '/wallet/transactions' },

  quests: { method: 'GET', path: '/quests' },
  acceptQuest: { method: 'POST', path: '/quests/:id/accept' },

  startDialogue: { method: 'POST', path: '/dialogues' },
  dialogue: { method: 'GET', path: '/dialogues/:id' },
  dialogueChoice: { method: 'POST', path: '/dialogues/:id/choice' },
  dialogueMessage: { method: 'POST', path: '/dialogues/:id/message' },

  inbox: { method: 'GET', path: '/inbox' },
  inboxAction: { method: 'POST', path: '/inbox/:id/action' },

  loanOffers: { method: 'GET', path: '/loans/offers', query: ['amount'] },
  takeLoan: { method: 'POST', path: '/loans' },
  loans: { method: 'GET', path: '/loans' },
  repayLoan: { method: 'POST', path: '/loans/:id/repay' },

  taxes: { method: 'GET', path: '/taxes' },
  payTaxes: { method: 'POST', path: '/taxes/pay' },
  taxReturn: { method: 'POST', path: '/taxes/return' },

  marketLocations: { method: 'GET', path: '/market/locations', query: ['worldId'] },
  locationOffers: { method: 'GET', path: '/market/locations/:id/offers' },
  createOffer: { method: 'POST', path: '/market/offers' },
  buyOffer: { method: 'POST', path: '/market/offers/:id/buy' },
  rentScooter: { method: 'POST', path: '/market/scooters/:itemId/rent' },

  rentLocation: { method: 'POST', path: '/market/locations/:id/rent' },
  auctions: { method: 'GET', path: '/auctions', query: ['worldId'] },
  bid: { method: 'POST', path: '/auctions/:id/bids' },
  businesses: { method: 'GET', path: '/businesses' },
  businessIdeas: { method: 'GET', path: '/businesses/ideas' },
  chooseIdea: { method: 'POST', path: '/businesses/:id/idea' },

  cryptoAssets: { method: 'GET', path: '/crypto/assets' },
  cryptoTrade: { method: 'POST', path: '/crypto/trade' },

  recipes: { method: 'GET', path: '/crafting/recipes', query: ['locationId'] },
  craft: { method: 'POST', path: '/crafting/craft' },
  inventory: { method: 'GET', path: '/inventory' },
  equip: { method: 'POST', path: '/inventory/equip' },

  challenges: { method: 'GET', path: '/challenges', query: ['worldId'] },
  attempt: { method: 'POST', path: '/challenges/:id/attempts' },
  leaderboard: { method: 'GET', path: '/leaderboards/:challengeId' },

  pois: { method: 'GET', path: '/map/pois', query: ['worldId'] },

  badges: { method: 'GET', path: '/badges' },
  claimBadges: { method: 'POST', path: '/badges/claim' },
  badgeTransaction: { method: 'GET', path: '/badges/:badgeId/transaction' },
});

/** The prefix of every REST path. */
export const API_PREFIX = '/api';
