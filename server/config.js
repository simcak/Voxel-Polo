// @ts-check
// SERVER_CONFIG: the only source of tunable values of the server (prices, rates, intervals, limits, tolerances,
// timeouts, nickname words). Physics and arenas are read from src/config.js, values the game needs as well from
// shared/src/constants.js; neither is copied here. Secrets live only in .env (see .env.example).
// Cron expressions are node-cron syntax (minute hour day month weekday).

export const SERVER_CONFIG = {
  server: {
    port: 8080,                       // when PORT is not set in .env
    host: '0.0.0.0',                  // every network interface: the computers of the LAN reach it
    page: 'dist/skyhoop.html',        // the game, relative to the repository root
    lanMetaTag: '<meta name="skyhoop-lan" content="1">', // tells the page a server is behind it
    autoInstall: true,                // `npm run lan` installs server/node_modules once when they are missing
    logLevel: 'info',
    logRequests: false,               // one log line per REST request (noisy on a LAN party)
    bodyLimitBytes: 65536,
    tickHz: 120,                      // the clock of the worlds and their arenas
  },

  // Defaults of the .env values (secrets have none: JWT_SECRET is generated per run when missing, with a warning).
  env: {
    dbPath: 'server/data/skyhoop.db', // relative to the repository root
    corsOrigin: 'http://localhost:5173',
    slmProvider: 'scripted',          // scripted | ollama
    ollamaUrl: 'http://127.0.0.1:11434',
    ollamaModel: 'qwen2.5:3b',
    jwtSecretBytes: 32,               // length of the generated per-run secret
  },

  auth: {
    tokenTtl: '30d',                  // a guest token lasts this long (@fastify/jwt expiresIn)
  },

  db: {
    busyTimeoutMs: 5000,
  },

  rateLimit: {
    windowSec: 10,                    // REST: at most `maxRequests` per player (or address) in this window
    maxRequests: 120,
  },

  ledger: {
    // Reason codes that may take the balance below zero (costs that run whether or not the player can pay).
    allowNegative: ['BUSINESS_FEES'],
    transactionsPage: 100,            // GET /wallet/transactions returns the newest this many
  },

  pricing: {
    coinStep: 1,                      // coins are whole: every tax and fee is rounded half up to this step
  },

  player: {
    startingCoins: 1500,
    startingLevel: 1,
    startingInventory: [
      { itemId: 'part-paint', qty: 4 },
      { itemId: 'part-metal', qty: 3 },
      { itemId: 'part-fabric', qty: 2 },
    ],
    cardValidYears: 3,                // the game card expires this many years after sign-up
  },

  // Generated nicknames: ONLINE the others see only these. Czech pairs agree in gender (m / f).
  nicknames: {
    cs: {
      m: {
        adjectives: ['Rychlý', 'Statečný', 'Tichý', 'Bystrý', 'Veselý', 'Zlatý', 'Modrý', 'Odvážný', 'Chytrý', 'Noční', 'Hbitý', 'Klidný'],
        nouns: ['Sokol', 'Orel', 'Drak', 'Jestřáb', 'Rorýs', 'Čáp', 'Netopýr', 'Komár', 'Kormorán', 'Bažant'],
      },
      f: {
        adjectives: ['Rychlá', 'Statečná', 'Tichá', 'Bystrá', 'Veselá', 'Zlatá', 'Modrá', 'Odvážná', 'Chytrá', 'Noční', 'Hbitá', 'Klidná'],
        nouns: ['Vlaštovka', 'Sova', 'Kometa', 'Raketa', 'Čejka', 'Jiskra', 'Liška', 'Volavka', 'Straka', 'Vážka'],
      },
    },
    en: {
      any: {
        adjectives: ['Swift', 'Brave', 'Quiet', 'Sharp', 'Merry', 'Golden', 'Blue', 'Bold', 'Clever', 'Night', 'Nimble', 'Calm'],
        nouns: ['Falcon', 'Eagle', 'Dragon', 'Hawk', 'Swallow', 'Owl', 'Comet', 'Rocket', 'Fox', 'Heron', 'Magpie', 'Kestrel'],
      },
    },
    // Own names containing one of these (lower case, without diacritics) are refused (and SLM lines with them).
    blocklist: ['kurv', 'kokot', 'pica', 'debil', 'zmrd', 'fuck', 'shit', 'bitch', 'nigg', 'hitler', 'nazi', 'admin', 'moderator'],
  },

  // The worlds (cities): everybody in one sees the same sky, a mode of src CONFIG.daylight.modes; the time of day
  // travels with `dayDigits` precision (world:snapshot dt, the match snapshots).
  world: {
    daytime: 'cycle',
    dayDigits: 1e4,
  },

  // The arena of every city: the first to sign up starts a countdown of `startDelaySec`; once everybody signed up is
  // ready it is cut to `readyDelaySec`. `returnAfterSec` after a match is over everybody is back in the city.
  // The prize of a match is taxed income: gross coins for a win, a draw or a loss, plus per goal.
  arena: {
    startDelaySec: 20,
    readyDelaySec: 4,
    returnAfterSec: 6,
    prize: { win: 300, draw: 150, loss: 60, perGoal: 25 },
  },

  match: {
    stepHz: 60,                       // fixed simulation step of a match on the server
    snapshotEverySteps: 2,            // a snapshot goes out every this many steps (30 per second)
    maxCatchUpSec: 0.25,              // a late tick simulates at most this much time
  },

  realtime: {
    rateSlack: 1.5,                   // a client may send this many times the nominal rate (network jitter)
    burstSec: 1,                      // the token bucket holds this many seconds of messages
    maxViolations: 40,                // dropped messages within `violationWindowSec` before the connection is closed
    violationWindowSec: 10,
    closeCode: 1008,                  // websocket close code: policy violation
    maxPayloadBytes: 65536,
    otherHz: 10,                      // any other client message (world:join, challenge:start, lobby…)
    move: {
      speedTolerance: 0.25,           // player:move may be this much faster than the fastest possible flight
      slackMeters: 4,                 // plus this much (rounding, a knock)
      boundsTolerance: 0.02,          // share of the roam ellipse beyond its edge
      ceilingTolerance: 5,            // metres above roam.ceiling
      groundTolerance: 3,             // metres below the terrain (water, a fall)
      footTolerance: 1.5,             // metres a walker may be off the ground (+ ground.standHeight of src/config.js)
    },
  },

  taxes: {
    // Income that is taxed later through a tax liability (instead of withheld at once): the business path.
    liableReasons: ['BUSINESS_REVENUE', 'SALE'],
    dueHours: 48,                     // a liability is due this long after it arose
    lateFeeEveryHours: 24,            // an overdue liability gets LATE_FEE_RATE added this often
    cron: '*/5 * * * *',              // checks due dates
  },

  loans: {
    minAmount: 100,
    maxAmount: 20000,
    dayLengthHours: 1,                // one day of a loan (termDays, paymentEveryDays) lasts this many real hours
    daysPerYear: 360,                 // the banking convention (ACT/360) the offers of the fixtures use
    maxActive: 3,                     // loans a player may have at once
    lateFeeRate: { FAMILY: 0, FRIEND: 0.02, BANK: 0.05, NON_BANK: 0.25 }, // share of an overdue installment
    cron: '*/5 * * * *',
  },

  market: {
    feeRate: 0.05,                    // market fee of a player's offer (paid by the buyer to the game)
    maxOffersPerPlayer: 20,
    maxQty: 99,
    minBasePrice: 1,
    maxBasePrice: 100000,
    rentDays: 1,                      // one rental lasts this many days
    groundTolerance: 0.5,             // a place may lie this far below the terrain (rounding of the data)
    probeHeight: 1,                   // the solid check looks this high above a place
    houseMarkerTolerance: 1,          // metres: a place this close to a house centre marks that building (auctions)
    vat: 'VAT',                       // the VAT rate (a key of TAX_RATES) of a player's offer and of a scooter rental
    scooterHourShare: 0.02,           // one hour of a rented scooter costs this share of its price (before VAT)
    restockCron: '0 4 * * *',         // the game's own offers get their stock back daily
  },

  auctions: {
    intervalHours: 24,                // a new round of auctions in every city
    perWorld: 3,                      // buildings per city and round
    durationHours: 20,
    leaseHours: 24,
    minStep: 50,
    startingPrice: { 1: 500, 2: 800, 3: 1200 }, // by DISTRICT_TIERS tier
    minFootprint: 60,                 // m²: smaller houses are not auctioned
    worlds: null,                     // null: every arena with roam (src/config.js)
    cron: '* * * * *',                // settles ended auctions, opens the next round when due
  },

  businesses: {
    cron: '*/10 * * * *',             // settles business days and ended leases
    dayHours: 24,                     // one business day
  },

  crypto: {
    feeRate: 0.015,
    stepMinutes: 30,                  // one price step (the history of the seed data is this far apart)
    historyLength: 96,
    crash: { chance: 0.02, minDrop: 0.2, maxDrop: 0.45 },
    minPrice: 0.01,
    priceDecimals: 2,
    qtyDecimals: 6,
    maxQty: 1e6,
    cron: '*/30 * * * *',
  },

  crafting: {
    requiresRental: true,             // crafting needs a rental at a place of the right specialization…
    officialBranchesOpen: true,       // …or an official branch of the game with that specialization
  },

  challenges: {
    // How strictly a proof is checked is shared with the mocks: CHALLENGE_PROOF in shared/src/constants.js.
    maxRings: 50,                     // limits of a proof (request size)
    maxSamples: 10000,
    tokenGraceSec: 60,                // a token lives timeLimitSec + this
    leaderboardSize: 10,
    logicPresenceRadius: 60,          // metres: a LOGIC puzzle is answered at its place (when the player is online)
    rotationCron: '*/5 * * * *',
  },

  dialogue: {
    timeoutMs: 8000,                  // the SLM answers within this, or the scripted dialogue takes over
    minConfidence: 0.6,               // a classification below this goes to the scripted keywords
    maxReplyChars: 400,
    historyMessages: 6,               // the SLM sees this many last messages
    temperature: 0.4,
  },

  content: {
    // Words that give away a scam before the decision (lower case, without diacritics, matched inside words): never in
    // what the player sees first (senders, NPC names, places on the map, choices, quests). The lesson comes after.
    giveawayWords: ['fake', 'scam', 'fraud', 'phishing', 'podvod', 'falesn'],
    inboxMinVariants: 4,              // every type of inbox message has at least this many variants
    badgeSymbolMax: 10,               // the symbol of a token on Solana (Token-2022 metadata) is at most this long
  },

  badges: {
    // Badges are minted on Solana (SOLANA_CLUSTER of shared/) once `chain:setup` made their mints and a paying key;
    // without them they are earned in the game and wait (PENDING) for the chain.
    rpcUrl: 'https://api.devnet.solana.com', // when SOLANA_RPC_URL is not set in .env
    explorer: 'https://explorer.solana.com',
    mintsFile: 'server/data/badgeMints.json', // the mint of every badge (npm --prefix server run chain:setup), from the repository root
    payerFile: 'server/data/solanaPayer.json',// the paying key made by chain:setup, when SOLANA_PAYER_SECRET is not set
    publicUrl: 'http://localhost:8080',       // where wallets fetch the metadata of a badge, when PUBLIC_URL is not set
    metaPath: '/badges/meta',                 // GET <metaPath>/:id.json and :id.svg (outside /api: wallets fetch them)
    verifyPath: '/verify',                    // the page that checks an address's badges on Solana itself (+ its scripts)
    mintEverySec: 15,                         // the worker sends what waits this often…
    batch: 10,                                // …at most this many mints at once
    maxAttempts: 5,                           // a mint that failed this often stays FAILED
    setupAirdropSol: 1,                       // chain:setup asks the devnet faucet for this much when the payer is short
    setupMinSol: 0.2,
    confirm: 'confirmed',                     // commitment of the transactions
  },

  inbox: {
    // Messages arrive one by one, only while the player is online and has fewer than INBOX_MAX_OPEN unresolved ones
    // (shared constants). Each player gets a mix of their own of the types and variants of the content inbox, this
    // share of them scams; a scenario that starts with a chat comes as this n-th message of a player.
    scamShare: 0.5,
    openings: { 'bank-scam': 3, 'crypto-get-rich': 8 },
    firstAfterSec: [15, 40],  // the first message comes this long (random, s) after the player is online…
    dripSec: [60, 180],       // …each next one this long after the previous one, or after the inbox stopped being full
    // A chat (or video) that opened a dialogue: these actions end it at these nodes (offered when the scenario has them).
    chatEndings: { REPORT: 'endReported', IGNORE: 'endIgnored' },
    cron: '*/5 * * * * *',    // how often the drip looks who is due (node-cron with seconds)
  },
};
