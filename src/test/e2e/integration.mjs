// The integration checklist of docs/CLAUDE.md §8.5 with two browsers against the real server: npm run test:integration
// (the production build, a fresh database). Each step reports on its own; the server's clock and the arena's clock are
// moved by the test where waiting for real time would take hours (auction end, ring flight, a whole match).
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';
import { CONFIG } from '../../config.js';
import { CHALLENGE_PROOF, TAX_RATES } from '../../../shared/src/constants.js';
import { EVENTS } from '../../../shared/src/events.js';
import { SERVER_CONFIG } from '../../../server/config.js';
import { OUT, check, intoWorld, launch, openGame, startGameServer, wait } from './harness.mjs';

const SETTLE = 900;                // ms for a REST answer and a redraw
const SEE_EACH_OTHER = 8000;       // ms for snapshots of the other player to arrive
const HOUR_MS = 3600e3;
const MS = 1000;
const RING_SPEED = 30;             // m/s of the synthetic ring flight (well under the top speed)
const QUICK_TARGET = 2;            // points of the fast-forwarded ONLINE match
const SIM_STEP = 0.25;             // s per fast-forward tick of the server's match clock
const MAX_STEPS = 20000;
const STEPS_PER_YIELD = 40;        // fast-forward ticks between two breaths for the websockets
const IN_ARENA = [0, 15, 0];       // world metres over the centre spot of the arena
const SPAWN_FAR = 100;             // metres: back where the rider was, not at the main square
const WAIT_STEP_MS = 50;
const ROOT = join(import.meta.dirname, '..', '..', '..');

/** A flight at constant speed from the start through every ring, sampled at CHALLENGE_PROOF.sampleHz. */
function ringFlight(ch, speed = RING_SPEED) {
  const points = [ch.position, ...ch.rings.map((r) => r.position)];
  const ringTimesMs = [];
  const samples = [];
  const step = MS / CHALLENGE_PROOF.sampleHz;
  let t = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const leg = (Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) / speed) * MS;
    for (let s = Math.ceil(t / step) * step; s < t + leg; s += step) {
      const k = (s - t) / leg;
      samples.push([s, a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k, a.z + (b.z - a.z) * k]);
    }
    t += leg;
    ringTimesMs.push(Math.round(t));
    samples.push([Math.round(t), b.x, b.y, b.z]);
  }
  return { timeMs: Math.round(t), ringTimesMs, samples };
}

/** Polls a condition of the server. */
async function waitFor(fn, what) {
  for (let t = 0; t < SEE_EACH_OTHER; t += WAIT_STEP_MS) {
    if (fn()) return;
    await wait(WAIT_STEP_MS);
  }
  throw new Error(`timed out: ${what}`);
}

const profile = (page) => page.evaluate(() => window.skyhoop.online.profile);
const call = (page, name, args) => page.evaluate(([n, a]) => window.skyhoop.online.api[n](a), [name, args]);

const server = await startGameServer();
const { ctx } = server;
const browser = await launch();
const pages = [];
const results = [];

async function step(name, run) {
  try {
    await run();
    results.push([true, name]);
    console.log(`✔ ${name}`);
  } catch (err) {
    results.push([false, name]);
    console.log(`✖ ${name}: ${err.message}`);
    for (const [i, p] of pages.entries()) await p.screenshot({ path: join(OUT, `integration-failed-${name.replace(/\W+/g, '-')}-${i}.png`) }).catch(() => {});
  }
}

const anna = await openGame(browser, server.url);
const bara = await openGame(browser, server.url);
const A = anna.page;
const B = bara.page;
pages.push(A, B);
let a;
let b;

await step('guest login, spawn over the city, the other player sees the first', async () => {
  await intoWorld(A);
  await intoWorld(B);
  a = await profile(A);
  b = await profile(B);
  check(a?.id && b?.id && a.id !== b.id, 'two players signed in');
  check(await A.evaluate(() => window.skyhoop.sim.phase === 'roam'), 'A flies over the city');
  const worldId = await A.evaluate(() => window.skyhoop.online.worldId);
  check(CONFIG.arenas[worldId]?.roam, `A is in a city world (${worldId})`);
  await B.waitForFunction((id) => window.skyhoop.online.stores.world.get().roster.some((p) => p.id === id), a.id, { timeout: SEE_EACH_OTHER });
  const seen = await B.evaluate((id) => new Promise((resolve) => {
    const off = window.skyhoop.events.on('world:snapshot', ({ players }) => players.some((p) => p[0] === id) && (off(), resolve(true)));
  }), a.id);
  check(seen, 'B gets the position of A in world:snapshot');
  const nickname = await B.evaluate((id) => window.skyhoop.online.stores.world.get().roster.find((p) => p.id === id).nickname, a.id);
  check(nickname === a.publicNickname, 'others see only the generated nickname');
});

await step('wallet: coins and the ledger', async () => {
  const wallet = await call(A, 'wallet');
  const ledger = await call(A, 'transactions');
  check(wallet.coins === SERVER_CONFIG.player.startingCoins, `starting capital (${wallet.coins})`);
  check(ledger.length > 0 && ledger.every((t) => t.reasonCode && t.description), 'every change has a transaction with a reason');
  check(wallet.gameCard.number.startsWith('SKY-'), 'the game card is a game one');
});

await step('emote between clients', async () => {
  const got = B.evaluate((id) => new Promise((resolve) => {
    const off = window.skyhoop.events.on('world:emote', (e) => e.playerId === id && (off(), resolve(e.emoteId)));
  }), a.id);
  await A.evaluate((t) => window.skyhoop.online.realtime.send(t, { emoteId: 'WAVE' }), EVENTS.EMOTE_SEND);
  check((await Promise.race([got, wait(SEE_EACH_OTHER).then(() => null)])) === 'WAVE', 'B receives the emote of A');
});

await step('unpaid tax: no boost and slower, paid: back', async () => {
  const amount = 300;
  const T = SERVER_CONFIG.taxes;
  ctx.payIncome(a.id, { gross: Math.round(amount / TAX_RATES.INCOME), reasonCode: T.liableReasons[0], description: 'integration' });
  ctx.clock.advance((T.dueHours + 1) * HOUR_MS);
  ctx.services.taxes.checkOverdue();
  await A.waitForFunction(() => window.skyhoop.online.restrictions.length > 0, null, { timeout: SEE_EACH_OTHER });
  const restrictions = await A.evaluate(() => window.skyhoop.online.restrictions);
  check(restrictions.includes('NO_BOOST') && restrictions.includes('SLOWED'), `restrictions ${restrictions}`);
  // The HUD draws the restriction on its next frame.
  const locked = await A.waitForFunction(() => document.querySelector('[data-boost]').classList.contains('is-locked'), null, { timeout: SEE_EACH_OTHER }).then(() => true, () => false);
  check(locked, 'the boost meter is locked');
  await A.waitForFunction(() => { const l = window.skyhoop.ctx.player.limits; return l?.noBoost && l.speed < 1; }, null, { timeout: SEE_EACH_OTHER });
  await call(A, 'payTaxes');
  await A.evaluate(() => window.skyhoop.online.refreshWallet());
  await A.waitForFunction(() => window.skyhoop.online.restrictions.length === 0, null, { timeout: SEE_EACH_OTHER });
});

await step('auction of a building and an own business', async () => {
  const worldId = await A.evaluate(() => window.skyhoop.online.worldId);
  ctx.services.auctions.tick(); // the tax step moved the clock past the day's auctions: the next ones open
  const [auction] = await call(A, 'auctions', { worldId });
  check(auction, 'an auction runs in the city');
  await call(A, 'bid', { id: auction.id, amount: Math.max(auction.startingPrice, auction.currentBid + auction.minStep) });
  ctx.clock.advance(Date.parse(auction.endsAt) - ctx.clock.now() + MS);
  ctx.services.auctions.tick();
  const businesses = await call(A, 'businesses');
  check(businesses.some((x) => x.buildingId === auction.buildingId), 'the winner runs a business in the building');
  const [idea] = await call(A, 'businessIdeas');
  const chosen = await call(A, 'chooseIdea', { id: businesses[0].id, ideaId: idea.id });
  check(chosen.outcome, 'choosing an idea comes with an outcome');
});

await step('ring challenge and the leaderboard', async () => {
  const worldId = await A.evaluate(() => window.skyhoop.online.worldId);
  const challenges = await call(A, 'challenges', { worldId });
  const c = challenges.find((x) => x.kind === 'RINGS');
  check(c, 'a RINGS challenge in the city');
  const started = A.evaluate((t) => new Promise((resolve) => window.skyhoop.online.realtime.on(t, resolve)), EVENTS.CHALLENGE_STARTED);
  await A.evaluate(([t, id]) => window.skyhoop.online.realtime.send(t, { challengeId: id }), [EVENTS.CHALLENGE_START, c.id]);
  const { token } = await started;
  const flight = ringFlight(c);
  ctx.clock.advance(flight.timeMs);
  const result = await call(A, 'attempt', { id: c.id, timeMs: flight.timeMs, proof: { token, ringTimesMs: flight.ringTimesMs, samples: flight.samples } });
  check(result.accepted, 'the server accepts a possible flight');
  const board = await call(B, 'leaderboard', { challengeId: c.id });
  check(board.some((e) => e.nickname === a.publicNickname && e.timeMs === flight.timeMs), 'B sees A on the leaderboard');
});

await step('the arena: both sign up, one match, a leave and a late join, the prize, back at the arena', async () => {
  const target = CONFIG.match.targetScore;
  CONFIG.match.targetScore = QUICK_TARGET; // the server's CONFIG: this process runs the server
  try {
    const world = ctx.hub.worlds.get('krakow');
    for (const [p, who] of [[A, a], [B, b]]) {
      // Flown into the arena (the server's record of the place, and the page's rider there).
      world.place(who.id, { x: IN_ARENA[0], y: IN_ARENA[1], z: IN_ARENA[2] }, 0, 0);
      await p.evaluate((at) => {
        const r = window.skyhoop.ctx.player;
        r.pos.set(...at);
        r.vel.set(0, 0, 0);
        window.__world = window.skyhoop.world;
      }, IN_ARENA);
      await p.waitForFunction(() => window.skyhoop.atArena && !document.querySelector('[data-arena]').hidden, null, { timeout: SEE_EACH_OTHER });
      await p.evaluate(() => window.skyhoop.arenaEnter());
    }
    await waitFor(() => world.arena.seats.size === 2, 'both signed up');
    world.arena.tick(SERVER_CONFIG.arena.startDelaySec, 0);
    for (const p of [A, B]) await p.waitForFunction(() => window.skyhoop.inArenaMatch, null, { timeout: SEE_EACH_OTHER });
    const ids = await Promise.all([A, B].map((p) => p.evaluate(() => window.skyhoop.playing.matchId)));
    check(ids[0] && ids[0] === ids[1], 'both are in the same match');
    await A.screenshot({ path: join(OUT, 'integration-arena-match.png') });

    // B leaves (a bot flies on) and is back in the city where the rider was, then takes over a bot again.
    await B.evaluate(() => window.skyhoop.leaveMatch());
    await B.waitForFunction(() => window.skyhoop.sim.phase === 'roam' && !window.skyhoop.playing, null, { timeout: SEE_EACH_OTHER });
    await waitFor(() => !world.arena.seats.has(b.id) && !world.members.get(b.id).busy, 'B is out of the match');
    const spawn = world.region.spawnAt;
    const back = world.members.get(b.id).p;
    check(Math.hypot(back[0] - spawn.x, back[2] - spawn.z) > SPAWN_FAR, 'B is not back at the square');
    await B.evaluate(() => window.skyhoop.arenaEnter());
    await B.waitForFunction((id) => window.skyhoop.inArenaMatch && window.skyhoop.playing.matchId === id, ids[0], { timeout: SEE_EACH_OTHER });

    for (let i = 0; i < MAX_STEPS && world.arena.phase === 'RUNNING'; i++) {
      world.arena.tick(SIM_STEP, 0);
      if (i % STEPS_PER_YIELD === 0) await wait(0);
    }
    check(world.arena.phase === 'IDLE', 'the match ended');
    for (const p of [A, B]) {
      await p.waitForFunction(() => window.skyhoop.arenaResult?.prize && window.skyhoop.sim.phase === 'roam', null, { timeout: SEE_EACH_OTHER * 2 });
      const [prize, atArena, same] = await p.evaluate(() => [window.skyhoop.arenaResult.prize, window.skyhoop.atArena, window.skyhoop.world === window.__world]);
      check(prize.grossAmount - prize.taxAmount === prize.netAmount && prize.taxAmount > 0, 'gross, tax and net');
      check(atArena, 'back in the city, at the arena');
      check(same, 'the city was not built again');
    }
    await A.screenshot({ path: join(OUT, 'integration-arena-prize.png') });
  } finally {
    CONFIG.match.targetScore = target;
  }
});

// The two players' pages are done: closing them leaves the (software) WebGL of the test machine to the next pages.
for (const p of [A, B]) await p.close();
pages.length = 0;

await step('dist/skyhoop.html by double-click: the city alone, practice in the arena', async () => {
  const { page, errors } = await openGame(browser, pathToFileURL(join(ROOT, 'dist', 'skyhoop.html')).href);
  pages.push(page);
  await page.waitForFunction(() => window.skyhoop.online.status === 'offline', null, { timeout: SEE_EACH_OTHER * 2 });
  await page.evaluate((at) => {
    window.skyhoop.welcome.done();
    window.skyhoop.pause = () => {};
    window.skyhoop.startWorld();
    window.skyhoop.ctx.player.pos.set(...at);
    window.skyhoop.arenaEnter(); // offline: Enter in the arena is a practice
  }, IN_ARENA);
  await page.waitForFunction(() => window.skyhoop.inPractice && ['countdown', 'play'].includes(window.skyhoop.sim.phase), null, { timeout: SEE_EACH_OTHER });
  const before = await page.evaluate(() => window.skyhoop.ctx.time);
  await wait(SETTLE * 2);
  check((await page.evaluate(() => window.skyhoop.ctx.time)) > before, 'the local game runs');
  check(!errors.length, `page errors: ${errors.join(' | ')}`);
});

for (const [name, { errors }] of [['A', anna], ['B', bara]]) if (errors.length) console.log(`page errors ${name}: ${errors.join(' | ')}`);
await browser.close();
await server.stop();
const failed = results.filter(([ok]) => !ok).length;
console.log(`integration: ${results.length - failed} passed, ${failed} failed · screenshots in ${OUT}`);
process.exit(failed ? 1 : 0);
