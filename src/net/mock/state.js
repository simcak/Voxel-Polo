// The mock server's state: seeded from shared/fixtures, plain JSON (it is kept in localStorage between reloads).
// Texts stay localized ({ cs, en }) and are resolved in the player's language when a response goes out.
import { CONFIG } from '../../config.js';
import { FIXTURES as F } from './fixtures.js';

const M = CONFIG.mock;
export const STATE_VERSION = 2;

/** A duration of `hours` game hours in real milliseconds (mock time runs CONFIG.mock.timeScale times faster). */
export const gameHours = (hours) => (hours * 3600e3) / M.timeScale;

/** A fresh world as the fixtures describe it, at real time `now` (ms). */
export function seedState(now) {
  const P = F.player;
  return {
    v: STATE_VERSION,
    seq: 0,
    token: null,
    player: { ...P.player, publicSeed: null },
    card: { ...P.gameCard },
    inventory: Object.fromEntries(P.inventory.map((i) => [i.itemId, i.qty])),
    ledger: P.transactions.map((t) => ({ ...t, createdAt: new Date(now).toISOString() })),
    inbox: F.inbox.map((m) => ({
      id: m.id, fixtureId: m.id, kind: m.kind, sender: m.sender, subject: m.subject, body: m.body, mediaUrl: m.mediaUrl ?? null,
      resolved: false, createdAt: new Date(now - m.minutesAgo * 60e3).toISOString(),
    })),
    quests: Object.fromEntries(F.quests.map((q) => [q.id, q.status])),
    dialogues: {},
    loans: [],
    taxes: { taxableIncome: 0, taxDebt: 0, dueAt: null, lateFee: 0, overdue: false },
    rentals: [],
    offers: F.offers.map((o) => ({ ...o, own: false })),
    auctions: F.auctions.map((a) => ({
      id: a.id, worldId: a.worldId, buildingId: a.buildingId, label: a.label, position: a.position, districtTier: a.districtTier,
      startingPrice: a.startingPrice, currentBid: a.currentBid, minStep: a.minStep, leaseHours: a.leaseHours,
      endsAt: now + gameHours(a.endsInHours), leader: a.currentBid > a.startingPrice ? 'bot' : null, ended: false,
    })),
    businesses: [],
    crypto: Object.fromEntries(F.crypto.assets.map((a) => [a.id, {
      price: a.history.at(-1),
      history: a.history.map((price, i) => ({ t: now - (a.history.length - 1 - i) * F.crypto.historyStepMinutes * 60e3, price })),
    }])),
    holdings: {},
    challenges: { logicIndex: 0, logicUntil: now + gameHours(F.challenges.find((c) => c.kind === 'LOGIC')?.activeHours ?? 0), done: {}, runs: {} },
    leaderboards: {},
    joinedAt: null,
    scamSent: false,
    arenas: {},                // worldId → the arena of that city (routes/arena.js)
    badges: {},                // badgeId → { earnedAt, claimedTo? } (routes/badges.js)
  };
}
