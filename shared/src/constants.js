// @ts-check
// Values that both the game (src/) and the server (server/) need. They live only here and are never copied.
// Anything only one side tunes belongs in its own config (src/config.js, server/config.js).

/** The only way players reach each other: a fixed whitelist of emotes (no text between players, ever). */
export const EMOTES = Object.freeze(['WAVE', 'THUMBS_UP', 'CLAP', 'LAUGH', 'WOW', 'HEART', 'THANKS', 'GG', 'SORRY', 'THINK']);

/** Tax rates as fractions. The server rounds every tax and fee (pricing.js); the client only shows them. */
export const TAX_RATES = Object.freeze({
  VAT: 0.21,            // DPH on purchases
  VAT_REDUCED: 0.12,    // snížená DPH (food, services)
  INCOME: 0.15,         // income from business, match prizes and rewards
});

/** Penalty for a tax paid after its due date, as a fraction of the overdue debt. */
export const LATE_FEE_RATE = 0.1;

/** Why the coins changed: every Transaction carries one, the client explains it from its texts. */
export const REASON_CODES = Object.freeze([
  'STARTING_BALANCE',
  'MATCH_PRIZE',
  'QUEST_REWARD',
  'CHALLENGE_REWARD',
  'DECISION_REWARD',
  'DECISION_PENALTY',
  'SCAM_LOSS',
  'SCAM_REPORTED',
  'PURCHASE',
  'SALE',
  'VAT',
  'INCOME_TAX',
  'TAX_PAYMENT',
  'LATE_FEE',
  'MARKET_FEE',
  'RENT',
  'AUCTION_BID',         // a bid held from the wallet until the auction ends (negative)
  'AUCTION_REFUND',      // the bid given back to the outbid player (positive)
  'AUCTION_WON',
  'BUSINESS_FEES',
  'BUSINESS_REVENUE',
  'CRAFTING',
  'LOAN_DISBURSED',
  'LOAN_REPAYMENT',
  'LOAN_FEE',
  'CRYPTO_BUY',
  'CRYPTO_SELL',
  'CRYPTO_FEE',
]);

export const ERROR_CODES = Object.freeze([
  'UNAUTHORIZED',
  'VALIDATION',
  'NOT_FOUND',
  'INSUFFICIENT_FUNDS',
  'REAL_DATA_BLOCKED',
  'RESTRICTED',
  'CONFLICT',
  'RATE_LIMITED',
  'INTERNAL',
]);

/** Restrictions for unpaid taxes. NO_BOOST and SLOWED apply in free flight only, NO_SKINS everywhere. */
export const RESTRICTIONS = Object.freeze(['NO_BOOST', 'NO_SKINS', 'SLOWED']);

/**
 * What the restrictions do in free flight (the arena is the same for everybody): the game flies by them and the
 * server checks player:move and challenge proofs by them. NO_SKINS: others see the DEFAULT skin.
 */
export const RESTRICTION_EFFECTS = Object.freeze({
  NO_BOOST: Object.freeze({ boost: false }),         // no boost, the endless boost over the city included
  SLOWED: Object.freeze({ speedFactor: 0.6 }),        // multiplies the speed of free flight
});

export const SHOP_SPECIALIZATIONS = Object.freeze(['SCOOTER', 'ENGINE', 'SKIN', 'CLOTHING', 'PARTS']);
export const LENDER_TYPES = Object.freeze(['FAMILY', 'FRIEND', 'BANK', 'NON_BANK']);
export const INBOX_ACTIONS = Object.freeze(['IGNORE', 'REPORT', 'REPLY', 'CLICK_LINK', 'SHARE_DATA', 'INVEST']);
export const INBOX_KINDS = Object.freeze(['EMAIL', 'SMS', 'AD', 'VIDEO_AD', 'CHAT']);
/**
 * What a message offers, by its kind and in the order of INBOX_ACTIONS: the same for a scam and a genuine one, so the
 * buttons never give it away. A message that opened a dialogue offers DIALOGUE_INBOX_ACTIONS (the rest is the chat).
 */
export const INBOX_KIND_ACTIONS = Object.freeze({
  EMAIL: Object.freeze(['IGNORE', 'REPORT', 'REPLY', 'CLICK_LINK', 'SHARE_DATA', 'INVEST']),
  SMS: Object.freeze(['IGNORE', 'REPORT', 'REPLY', 'CLICK_LINK']),
  AD: Object.freeze(['IGNORE', 'REPORT', 'CLICK_LINK']),
  VIDEO_AD: Object.freeze(['IGNORE', 'REPORT', 'CLICK_LINK', 'INVEST']),
  CHAT: Object.freeze(['IGNORE', 'REPORT']),
});
export const DIALOGUE_INBOX_ACTIONS = Object.freeze(['IGNORE', 'REPORT']);
/** No new message arrives while a player has this many unresolved ones: the inbox never piles up. */
export const INBOX_MAX_OPEN = 2;
export const POI_KINDS = Object.freeze(['SHOP', 'CRAFTING', 'QUEST', 'NPC', 'LOGIC', 'ARENA', 'AUCTION', 'BANK']);
export const ITEM_KINDS = Object.freeze(['SCOOTER', 'PART', 'SKIN', 'CLOTHING']);
export const TRANSACTION_TYPES = Object.freeze(['INCOME', 'PURCHASE', 'TAX', 'FEE', 'LOAN', 'INVESTMENT', 'REWARD', 'PENALTY']);
export const VERDICTS = Object.freeze(['GOOD', 'NEUTRAL', 'BAD']);
export const QUEST_KINDS = Object.freeze(['STORY', 'BUSINESS', 'CHALLENGE']);
export const QUEST_STATUSES = Object.freeze(['AVAILABLE', 'ACTIVE', 'DONE']);
export const CHALLENGE_KINDS = Object.freeze(['RINGS', 'DISCOVERY', 'LOGIC']);
export const NOTIFICATION_KINDS = Object.freeze(['INFO', 'WARNING', 'REWARD', 'TAX', 'AUCTION', 'MATCH', 'BADGE']);

/**
 * Achievement badges: proof of what a player learned, minted as non-transferable tokens on Solana (never coins, never
 * money). What earns each one is content (shared/fixtures/badges.json), the chain side lives on the server only.
 */
export const BADGE_IDS = Object.freeze([
  'SCAM_SPOTTER', 'BANK_GUARD', 'WISE_BORROWER', 'TAX_PAYER', 'FIRST_BUSINESS', 'AUCTION_WINNER', 'RING_MASTER',
  'ARENA_WINNER', 'DRAINER_DODGER',
]);
/** A badge earned in the game · on the chain · minting failed and is tried again. */
export const BADGE_STATUSES = Object.freeze(['PENDING', 'MINTED', 'FAILED']);
/** The Solana cluster the badges live on: a test network, the tokens are worth nothing. */
export const SOLANA_CLUSTER = 'devnet';
/** The token program of the badges: Token-2022 (its extensions make a token non-transferable and carry its name). */
export const SOLANA_TOKEN_PROGRAM = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb';

/**
 * What a rider is doing, by index on the wire (player:move `m`, world:snapshot, the match protocol): on the scooter,
 * fallen off and dazed, on foot (walking to it or away from a parked one), climbing back on, sitting out a foul.
 */
export const RIDER_MODES = Object.freeze(['fly', 'down', 'walk', 'mount', 'bench']);

/**
 * The arena of a city (ArenaState.phase): nobody signed up · people sign up and a countdown runs · a match is on
 * (latecomers take over a bot, leavers hand theirs to one).
 */
export const ARENA_PHASES = Object.freeze(['IDLE', 'GATHERING', 'RUNNING']);
export const CRYPTO_SIDES = Object.freeze(['BUY', 'SELL']);

/** Scooter skins. The colours of each one are in src/config.js (scooter.skins[skinId]). */
export const SKIN_IDS = Object.freeze(['DEFAULT', 'SUNSET', 'MINT', 'NIGHT', 'GOLD', 'DRAGON']);

export const LOCALES = Object.freeze(['cs', 'en']);
export const DEFAULT_LOCALE = 'cs';

/** Realtime rates. The server drops what comes faster (rate limit). */
export const REALTIME = Object.freeze({
  worldSnapshotHz: 12,  // world:snapshot from the server
  moveHz: 12,           // player:move from a client
  emoteCooldownSec: 3,  // between two emote:send of one player
});

/**
 * Price bands of a city: the closer to the arena (world 0, 0), the dearer the rent, the auctions and the shops.
 * A place belongs to the first band whose `maxDistance` (horizontal world metres from the arena) it lies within.
 */
export const DISTRICT_TIERS = Object.freeze([
  Object.freeze({ tier: 3, maxDistance: 1300 }),
  Object.freeze({ tier: 2, maxDistance: 2000 }),
  Object.freeze({ tier: 1, maxDistance: Infinity }),
]);

/**
 * The fictitious game card a player has in the phone (the thing scammers try to steal). It must never look like a
 * real card: it starts with `prefix`, and its digits are made to FAIL the Luhn check, so detectRealData tells it apart.
 */
export const GAME_CARD = Object.freeze({ prefix: 'SKY-', groups: 4, groupLength: 4 });

/** A guest nickname. ONLINE others see only a generated one (server), the own name shows only on a LAN. */
export const NICKNAME = Object.freeze({ minLength: 2, maxLength: 16 });

/** Free text of a player in a dialogue (open questions), checked by detectRealData on both sides. */
export const DIALOGUE = Object.freeze({ maxMessageLength: 280 });

/** Renting a scooter instead of buying it (POST /market/scooters/:itemId/rent): the longest rental in hours. */
export const SCOOTER_RENTAL = Object.freeze({ maxHours: 24 });

/**
 * The flight samples a client records during a RINGS challenge for its ChallengeProof, and how strictly a proof is
 * checked (challengeProof.js: the server and the mocks of the frontend check the same way).
 */
export const CHALLENGE_PROOF = Object.freeze({
  sampleHz: 10,
  speedTolerance: 0.15,       // over the fastest possible flight of src/config.js
  ringTolerance: 3,           // metres beyond a ring's radius
  latencyToleranceMs: 2000,   // timeMs may exceed the clock since challenge:start by this much
  finishToleranceMs: 300,     // between the last ring and timeMs
  sampleSlackMeters: 2,       // a flight sample may be this much further than the top speed allows
  minSampleCoverage: 0.6,     // share of sampleHz the samples must reach
});
