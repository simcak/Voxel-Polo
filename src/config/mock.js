// The mock server and the DevPanel (development builds only: the build leaves them out).
// A part of CONFIG (src/config.js); the same units and rules as there.
export default {
  // ── Mocks (development only: the build leaves them out of dist/) ───────────
  // A stand-in for the server on top of shared/fixtures, so the frontend runs without the backend. The server owns
  // these numbers once it is there. Times are seconds of real time; mock game time runs `timeScale` times faster.
  mock: {
    latency: [0.04, 0.2],       // a REST call takes this long
    persist: true,              // keep the mock state in localStorage (the DevPanel resets it)
    storageKey: 'skyhoop.mock.v1',
    timeScale: 60,              // one real second is a game minute: tax due dates, loans, auctions, businesses
    tick: 1,                    // seconds between two rounds of the mock's clock (due dates, bidders, buyers)
    ledgerLength: 60,           // transactions GET /wallet/transactions returns
    // The fake bank adviser (scenarios.json): the quest it closes; reporting or ignoring its chat message in the inbox
    // ends the dialogue at these nodes.
    scam: { scenarioId: 'bank-scam', questId: 'quest-bank-safety', endings: { REPORT: 'endReported', IGNORE: 'endIgnored' } },
    // The inbox fills one by one as on the server: a mix of the types and variants of the fixtures (`scamShare` of them
    // scams) with the adviser's chat as the `scamAt`-th message, the first `firstAfter` seconds after the first
    // world:join, each next `every` seconds later; nothing while INBOX_MAX_OPEN messages wait (shared constants).
    inbox: { scamAt: 3, scamShare: 0.5, firstAfter: [15, 40], every: [60, 180] },
    loans: { min: 100, max: 20000 },                        // coins one can ask for
    taxes: { filingHours: 12, dueHours: 24, warnHours: 6 },  // game hours: to file a return, to pay, warning before
    crypto: { step: 5, history: 96, floor: 0.01, minFee: 1 }, // seconds between price moves, points kept, lowest price
    // Own offers: a buyer comes with `sellChance` per second, × (fair price / asked price) ^ priceElasticity (at most
    // cheapBoost times more often for a cheap offer).
    market: { minPrice: 1, maxPrice: 100000, sellChance: 0.02, priceElasticity: 3, cheapBoost: 3 },
    auctions: { botDelay: [4, 12], botChance: 0.7, botLimit: 1.6 }, // a bot outbids after this many s, up to this × the start
    business: { settleHours: 6 },                          // game hours between two settlements of a business
    scooterRental: { hourShare: 0.02 },                    // one hour costs this share of the scooter's price (the longest: SCOOTER_RENTAL)
    bots: {
      count: 4, speed: [16, 28], height: [95, 130], emoteEvery: [10, 25], answerRadius: 150, answerDelay: 1.2,
      skins: ['SUNSET', 'MINT', 'NIGHT', 'GOLD', 'DRAGON', 'DEFAULT'], answers: { to: 'WAVE', with: 'WAVE' },
    },
    // Challenges: top speed of a DISCOVERY flight (m/s; a RINGS proof is checked like on the server, shared
    // CHALLENGE_PROOF), the leaderboard.
    challenges: { maxSpeed: 90, boardLength: 10, seedTimes: [38500, 44200, 51800], discoveryQuest: 'quest-dragon' },
    // The arena of a city: the countdown after the first seat (seconds; once all are ready `readyDelay`), and `people`
    // made-up players who sign up `joinAfter` seconds after you and are ready `readyAfter` seconds later.
    arena: { startDelay: 10, readyDelay: 2, people: 2, joinAfter: [1.5, 4], readyAfter: [1, 3] },
    prize: { played: 60, win: 240, goal: 20 },             // gross prize of a match of the arena
    daytime: 'cycle',                                      // the sky of the mock world (a mode of daylight.modes)
  },
};
