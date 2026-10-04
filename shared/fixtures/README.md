# shared/fixtures

Sample data for the frontend mocks (`src/net/mock/`) and the seed of the backend. Everything is in world metres
(the arena at 0, 0, 0; +x east, +z south), positions checked against `Region` and `cityPlan` at the default pitch size.

- Texts of content are `{ "cs": "…", "en": "…" }`; the server (and the mock) sends the player's locale.
- Fields that are not in the API types (`shared/src/types.js`) are **seed-only** and stay on the server:
  `isScam`, `actions` (outcome of every inbox action), `isOfficialBranch`, `scenarioId`, `rotation`, `activeHours`,
  `radius`, `volatility`, `drift`, `revenuePerDay`, `skinId` of items, `endsInHours` (an auction ends this long after
  seeding), `minutesAgo` (a message arrived this long before seeding), `paymentEveryDays`, `lender`.
- `scenarios.json`: dialogue graphs. A node has `npc` and/or `system` text, `choices` (`next` node) and/or
  `freeText` (keywords per locale, lower case without diacritics, matched as substrings; `fallback` node), or an
  `outcome` (key into `outcomes`, a DecisionOutcome with localized texts). `opening` is the chat message that starts
  a scenario coming by phone; `followUps` are inbox messages sent after an outcome.
- `badges.json`: the badges (BADGE_IDS) with their `trigger`: an event of the server's bus and the fields it must match
  (shared/src/badges.js). `symbol` and `color` are for the token on Solana and its picture.
- `solanaSample.json`: SAMPLE DATA, not from a real chain. Solana JSON-RPC answers for one badge (its token account,
  mint and minting transaction): the mocks' demo badge and the tests use it as it is, the sample chain of the server
  (`SOLANA_SAMPLE=1`) as the template of every badge it mints (its own ids put in).
- `lessons.json`: DecisionOutcome templates for coin changes outside scenarios; `{name}` placeholders are filled
  by the server.
- `crypto.json`: `history` is a list of prices `historyStepMinutes` apart, ending now.
- Auction `buildingId` = `'<worldId>:<index>'` into `cityPlan(cfg, pitchScale(CONFIG.pitch.defaultSize)).houses`.
