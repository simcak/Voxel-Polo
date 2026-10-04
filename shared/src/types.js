// @ts-check
// Domain types of the shared contract (docs/CLAUDE.md §6.2) as JSDoc. Import them with
//   /** @typedef {import('../../shared/src/types.js').Player} Player */
// Conventions (§6.0): ids are strings, time is an ISO 8601 string (snapshots: server time in ms), coins are whole
// numbers (crypto quantities may be fractional), positions are world metres (the arena at 0, 0, 0; +x east, +z south,
// y up), texts of content come in the player's locale. Fields the server keeps for itself (isScam, scores,
// sellerId, isOfficialBranch) are never part of these types.

export {};

/** @typedef {'cs' | 'en'} Locale */
/** @typedef {{ x: number, y: number, z: number }} Vec3 */
/** @typedef {string} WorldId  id of an arena with free flight in src/config.js (colosseum, krakow) */

/**
 * @typedef {'UNAUTHORIZED' | 'VALIDATION' | 'NOT_FOUND' | 'INSUFFICIENT_FUNDS' | 'REAL_DATA_BLOCKED'
 *   | 'RESTRICTED' | 'CONFLICT' | 'RATE_LIMITED' | 'INTERNAL'} ErrorCode
 */
/** @typedef {{ code: ErrorCode, message: string }} ApiError */
/**
 * Every REST response.
 * @template T
 * @typedef {{ ok: true, data: T } | { ok: false, error: ApiError }} ApiResponse
 */

/** @typedef {'NO_BOOST' | 'NO_SKINS' | 'SLOWED'} PlayerRestriction */
/** @typedef {'WAVE' | 'THUMBS_UP' | 'CLAP' | 'LAUGH' | 'WOW' | 'HEART' | 'THANKS' | 'GG' | 'SORRY' | 'THINK'} EmoteId */
/** @typedef {'DEFAULT' | 'SUNSET' | 'MINT' | 'NIGHT' | 'GOLD' | 'DRAGON'} SkinId */
/** @typedef {string} ReasonCode  one of REASON_CODES (constants.js) */

/**
 * @typedef {object} Player
 * @property {string} id
 * @property {string} nickname        the player's own name (LAN, the phone)
 * @property {string} publicNickname  generated; the only name others see ONLINE (roster, leaderboards, matches)
 * @property {Locale} locale
 * @property {number} level
 * @property {number} coins
 * @property {number} taxDebt
 * @property {PlayerRestriction[]} restrictions
 * @property {SkinId} skinId
 * @property {string} createdAt
 */

/**
 * The fictitious card in the phone: `SKY-` and digits that fail Luhn (GAME_CARD).
 * @typedef {{ number: string, holder: string, expires: string }} GameCard
 */

/**
 * @typedef {object} Wallet
 * @property {number} coins
 * @property {number} taxDebt
 * @property {PlayerRestriction[]} restrictions
 * @property {GameCard} gameCard
 */

/** @typedef {'INCOME' | 'PURCHASE' | 'TAX' | 'FEE' | 'LOAN' | 'INVESTMENT' | 'REWARD' | 'PENALTY'} TransactionType */

/**
 * One line of the ledger: every change of coins is one, with a reason and an explanation.
 * @typedef {object} Transaction
 * @property {string} id
 * @property {number} amount          signed change of coins (the net amount for taxed income)
 * @property {TransactionType} type
 * @property {ReasonCode} reasonCode
 * @property {number} [grossAmount]
 * @property {number} [taxAmount]
 * @property {number} [netAmount]
 * @property {string} description
 * @property {string} createdAt
 */

/** @typedef {'GOOD' | 'NEUTRAL' | 'BAD'} Verdict */

/**
 * What would have happened after another choice.
 * @typedef {{ choiceLabel: string, outcomeSummary: string, coinsDelta: number }} AlternativePath
 */

/**
 * Returned after EVERY educational decision: what happened and why, coins before and after tax, and the other paths.
 * @typedef {object} DecisionOutcome
 * @property {number} coinsDelta
 * @property {number} [grossAmount]
 * @property {number} [taxAmount]
 * @property {number} [netAmount]
 * @property {Verdict} verdict
 * @property {string} lessonId
 * @property {string} title
 * @property {string} explanation
 * @property {AlternativePath[]} alternativePaths
 */

/** @typedef {{ id: string, from: 'NPC' | 'PLAYER' | 'SYSTEM', text: string, createdAt: string }} DialogueMessage */
/** @typedef {{ id: string, label: string }} DialogueChoice */

/**
 * @typedef {object} DialogueSession
 * @property {string} id
 * @property {string} npcId
 * @property {string} npcName       the NPC's name in the player's language (never the id)
 * @property {string} scenarioId
 * @property {DialogueMessage[]} messages
 * @property {DialogueChoice[]} [pendingChoices]
 * @property {boolean} allowsFreeText
 * @property {'ACTIVE' | 'FINISHED'} status
 * @property {DecisionOutcome} [outcome]
 */

/** @typedef {'EMAIL' | 'SMS' | 'AD' | 'VIDEO_AD' | 'CHAT'} InboxKind */
/** @typedef {'IGNORE' | 'REPORT' | 'REPLY' | 'CLICK_LINK' | 'SHARE_DATA' | 'INVEST'} InboxAction */

/**
 * A message in the phone. Whether it is a scam is known only to the server.
 * @typedef {object} InboxMessage
 * @property {string} id
 * @property {InboxKind} kind
 * @property {string} sender
 * @property {string} subject
 * @property {string} body
 * @property {string} [mediaUrl]
 * @property {InboxAction[]} availableActions  by kind (INBOX_KIND_ACTIONS), never by whether it is a scam
 * @property {string} [dialogueId]  a chat (or video) that opened a DialogueSession: answer it there (GET /dialogues/:id);
 *   REPORT / IGNORE in availableActions end that dialogue
 * @property {boolean} resolved
 * @property {string} createdAt
 */

/**
 * @typedef {object} Quest
 * @property {string} id
 * @property {'STORY' | 'BUSINESS' | 'CHALLENGE'} kind
 * @property {string} title
 * @property {string} summary
 * @property {'AVAILABLE' | 'ACTIVE' | 'DONE'} status
 * @property {string} [npcId]
 * @property {WorldId} [worldId]
 * @property {Vec3} [position]
 */

/** @typedef {'FAMILY' | 'FRIEND' | 'BANK' | 'NON_BANK'} LenderType */

/**
 * A loan offer for the asked amount. Rates are fractions per year (interestRate, apr = RPSN).
 * @typedef {object} LoanOffer
 * @property {string} id
 * @property {LenderType} lenderType
 * @property {number} amount
 * @property {number} interestRate
 * @property {number} apr
 * @property {number} fees
 * @property {number} termDays
 * @property {number} installment
 * @property {string[]} risks
 * @property {string[]} pros
 */

/**
 * @typedef {object} Loan
 * @property {string} id
 * @property {string} offerId
 * @property {number} principal
 * @property {number} remaining
 * @property {string} nextDueAt
 * @property {'ACTIVE' | 'LATE' | 'PAID'} status
 * @property {{ dueAt: string, amount: number }[]} schedule
 */

/**
 * @typedef {object} TaxState
 * @property {number} taxDebt
 * @property {string} [dueAt]
 * @property {number} lateFee
 * @property {boolean} isOverdue
 * @property {{ label: string, amount: number }[]} breakdown
 */

/** Price of a purchase: base + VAT + fees = total. vatRate is a fraction (TAX_RATES). */
/** @typedef {{ basePrice: number, vatRate: number, vatAmount: number, fees: number, total: number }} PriceBreakdown */

/** @typedef {'SCOOTER' | 'PART' | 'SKIN' | 'CLOTHING'} ItemKind */
/** skinId: the look a SKIN item gives (POST /inventory/equip). */
/** @typedef {{ itemId: string, kind: ItemKind, name: string, skinId?: SkinId }} ItemRef */
/** @typedef {{ item: ItemRef, qty: number }} InventoryItem */
/** @typedef {'SCOOTER' | 'ENGINE' | 'SKIN' | 'CLOTHING' | 'PARTS'} ShopSpecialization */
/** @typedef {1 | 2 | 3} DistrictTier  3 the dearest, nearest the arena (DISTRICT_TIERS) */

/**
 * A fixed market place of a city. Whether it is a branch of the game itself stays on the server.
 * @typedef {object} ShopLocation
 * @property {string} id
 * @property {WorldId} worldId
 * @property {string} name
 * @property {ShopSpecialization} specialization
 * @property {Vec3} position
 * @property {DistrictTier} districtTier
 * @property {number} rentPerDay
 */

/**
 * An offer on the market: an item and its price, never the seller, never free text.
 * @typedef {{ id: string, locationId: string, item: ItemRef, price: PriceBreakdown, stock: number }} MarketOffer
 */

/**
 * A place a player rented at a market location (to sell and craft there).
 * @typedef {{ locationId: string, endsAt: string, rentPerDay: number }} Rental
 */

/**
 * A scooter rented for some hours instead of bought: its look only, no effect on the physics.
 * @typedef {{ itemId: string, endsAt: string }} ScooterRental
 */

/**
 * A building up for auction. buildingId = '<worldId>:<index>' where index points into
 * cityPlan(CONFIG.arenas[worldId], pitchScale(CONFIG.pitch.defaultSize)).houses (src/world/city/plan.js,
 * src/world/Pitch.js): the open world is always built at the default pitch size, so every client and the server
 * see the same houses.
 * @typedef {object} Auction
 * @property {string} id
 * @property {WorldId} worldId
 * @property {string} buildingId
 * @property {Vec3} position
 * @property {DistrictTier} districtTier
 * @property {number} startingPrice
 * @property {number} currentBid
 * @property {number} minStep
 * @property {string} endsAt
 * @property {number} leaseHours
 */

/**
 * A shop a player runs in a won building (buildingId as in Auction).
 * @typedef {object} Business
 * @property {string} id
 * @property {string} buildingId
 * @property {string} ownerId
 * @property {string} [ideaId]    left out until the owner picks one (POST /businesses/:id/idea)
 * @property {string} leaseEndsAt
 * @property {number} dailyFees
 * @property {number} revenueToday
 */

/**
 * A business idea to pick from (no free text).
 * @typedef {{ id: string, title: string, summary: string, specialization: ShopSpecialization, startCost: number, dailyFees: number, risk: 'LOW' | 'MEDIUM' | 'HIGH' }} BusinessIdea
 */

/** @typedef {{ id: string, symbol: string, price: number, history: { t: string, price: number }[] }} CryptoAsset */
/** @typedef {{ assetId: string, qty: number, avgPrice: number }} CryptoHolding */
/** @typedef {'BUY' | 'SELL'} CryptoSide */

/**
 * @typedef {object} Recipe
 * @property {string} id
 * @property {ItemRef} output
 * @property {{ itemId: string, qty: number }[]} inputs
 * @property {number} cost
 * @property {ShopSpecialization} locationSpecialization
 */

/** @typedef {{ position: Vec3, radius: number, yaw: number }} Ring  yaw in radians: the direction to fly through */

/**
 * @typedef {object} Challenge
 * @property {string} id
 * @property {WorldId} worldId
 * @property {'RINGS' | 'DISCOVERY' | 'LOGIC'} kind
 * @property {string} label       in the player's locale
 * @property {Vec3} position
 * @property {Ring[]} [rings]
 * @property {number} [timeLimitSec]
 * @property {number} reward
 * @property {string} [activeUntil]
 * @property {string} [npcId]     LOGIC: the puzzle is a dialogue with this NPC (POST /dialogues { npcId }) at `position`
 */

/**
 * Proof of a flight: the token of challenge:started, the times the rings were passed (ms after the start) and
 * samples [ms after the start, x, y, z] at CHALLENGE_PROOF.sampleHz.
 * @typedef {{ token: string, ringTimesMs: number[], samples: [number, number, number, number][] }} ChallengeProof
 */

/** @typedef {{ rank: number, nickname: string, timeMs: number }} LeaderboardEntry */

/** @typedef {'SHOP' | 'CRAFTING' | 'QUEST' | 'NPC' | 'LOGIC' | 'ARENA' | 'AUCTION' | 'BANK'} PoiKind */

/**
 * A place on the map. refId points to what it stands for (a ShopLocation, NPC, Quest, Auction or Challenge id).
 * @typedef {{ id: string, worldId: WorldId, kind: PoiKind, label: string, position: Vec3, refId?: string }} MapPoi
 */

/**
 * A place in the line-up of the arena of a city: who (the generated nickname and the skin others see), where (team,
 * role and index of src/config.js lineup) and whether they are ready; `riderId` is their rider while a match runs.
 * @typedef {object} ArenaSeat
 * @property {string} playerId
 * @property {string} nickname
 * @property {SkinId} skinId
 * @property {string} team
 * @property {string} role
 * @property {number} index
 * @property {boolean} ready
 * @property {number} [riderId]
 */

/**
 * The arena of a city as everybody in that world sees it. `startsIn`: seconds until the match starts (GATHERING, as of
 * sending); `matchId` and `score` (points per team, in the order of the arena's teams) while RUNNING.
 * @typedef {object} ArenaState
 * @property {WorldId} worldId
 * @property {'IDLE' | 'GATHERING' | 'RUNNING'} phase
 * @property {ArenaSeat[]} seats
 * @property {number} [startsIn]
 * @property {string} [matchId]
 * @property {number[]} [score]
 */

/**
 * @typedef {object} Notification
 * @property {'INFO' | 'WARNING' | 'REWARD' | 'TAX' | 'AUCTION' | 'MATCH' | 'BADGE'} kind
 * @property {string} title
 * @property {string} body
 * @property {string} [refId]
 */

/** A player in a world as the others see them: the generated nickname and the skin. */
/** @typedef {{ id: string, nickname: string, skinId: SkinId }} WorldPlayer */

/** @typedef {'SCAM_SPOTTER' | 'BANK_GUARD' | 'WISE_BORROWER' | 'TAX_PAYER' | 'FIRST_BUSINESS' | 'AUCTION_WINNER' | 'RING_MASTER' | 'ARENA_WINNER' | 'DRAINER_DODGER'} BadgeId */
/** @typedef {'PENDING' | 'MINTED' | 'FAILED'} BadgeStatus */

/**
 * A badge as the player reads it (in their language): what it is for, and `mint`, the address of its token on Solana
 * (SOLANA_CLUSTER) once the server set the chain up.
 * @typedef {{ id: BadgeId, name: string, description: string, mint?: string }} BadgeDef
 */

/**
 * A badge a player earned. The server mints it to an address it keeps for the player (no wallet needed); `signature`
 * is the minting transaction once MINTED. `claimedTo`: a wallet of a parent or teacher that got a copy.
 * @typedef {object} Badge
 * @property {BadgeId} badgeId
 * @property {string} earnedAt
 * @property {BadgeStatus} status
 * @property {string} [owner]
 * @property {string} [signature]
 * @property {string} [claimedTo]
 */

/**
 * The transaction that minted a badge, as a story: who paid the fee (the game), how much (lamports, 10⁻⁹ SOL), when
 * (slot: the network's clock; blockTime: Unix seconds) and what each step did (the program and its parsed action,
 * e.g. ATA createIdempotent, TOKEN_2022 mintTo).
 * @typedef {object} BadgeTransaction
 * @property {string} signature
 * @property {number} slot
 * @property {number | null} blockTime
 * @property {number} feeLamports
 * @property {string} feePayer
 * @property {string} owner
 * @property {string} mint
 * @property {{ program: 'SYSTEM' | 'ATA' | 'TOKEN_2022' | 'OTHER', action: string }[]} steps
 */
