import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMockServer } from '../net/mock/index.js';
import { classify, deliverNext, normalize } from '../net/mock/routes/talk.js';
import { verifyProof } from '../net/mock/routes/world.js';
import { setTaxDebt } from '../net/mock/routes/money.js';
import { mintDemoBadges } from '../net/mock/routes/badges.js';
import { createApi } from '../net/api.js';
import { EVENTS } from '../../shared/src/events.js';
import { BADGE_IDS, INBOX_MAX_OPEN, TAX_RATES } from '../../shared/src/constants.js';
import { CONFIG } from '../config.js';

const PEOPLE = CONFIG.mock.arena.people;

/** A seeded mock (no storage, a fixed random) and the API on top of it, signed in. */
async function signedIn() {
  let seed = 7;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const server = createMockServer({ storage: null, random });
  const api = createApi((req) => Promise.resolve(server.handle(req)));
  const { token } = await api.guest({ nickname: 'Tester', locale: 'en' });
  api.setToken(token);
  return { server, api };
}

test('every call but the guest login needs the token', async () => {
  const server = createMockServer({ storage: null });
  const api = createApi((req) => Promise.resolve(server.handle(req)));
  await assert.rejects(api.wallet(), (e) => e.code === 'UNAUTHORIZED');
  await assert.rejects(api.guest({ nickname: 'x', locale: 'en' }), (e) => e.code === 'VALIDATION');
  await assert.rejects(api.guest({ nickname: 'me@mail.com', locale: 'en' }), (e) => e.code === 'REAL_DATA_BLOCKED');
});

test('free text is sorted by keywords without diacritics', () => {
  assert.equal(normalize('Prodej STARÝ skútr'), 'prodej stary skutr');
  const freeText = { categories: [{ id: 'sell', keywords: { cs: ['prodej'], en: ['sell'] } }] };
  assert.equal(classify(freeText, 'Prodej ho!').id, 'sell');
  assert.equal(classify(freeText, 'no idea'), null);
});

test('Bob: an open answer leads to a taxed reward, real data is refused', async () => {
  const { api } = await signedIn();
  let d = await api.startDialogue({ npcId: 'bob' });
  d = await api.dialogueChoice({ id: d.id, choiceId: 'dontBorrow' });
  assert.equal(d.allowsFreeText, true);
  await assert.rejects(api.dialogueMessage({ id: d.id, text: 'call me on +420 777 123 456' }), (e) => e.code === 'REAL_DATA_BLOCKED');
  d = await api.dialogueMessage({ id: d.id, text: 'Sell your old one' });
  assert.equal(d.status, 'FINISHED');
  const o = d.outcome;
  assert.equal(o.verdict, 'GOOD');
  assert.equal(o.taxAmount, Math.round(o.grossAmount * TAX_RATES.INCOME));
  assert.equal(o.netAmount, o.grossAmount - o.taxAmount);
  assert.ok(o.alternativePaths.length > 0);
  assert.equal((await api.wallet()).coins, 1500 + o.netAmount);
});

test('the bank scam: giving away the game card costs coins, the card itself is not "real data"', async () => {
  const { api } = await signedIn();
  const d = await api.startDialogue({ scenarioId: 'bank-scam' });
  const end = await api.dialogueMessage({ id: d.id, text: 'SKY-4929-1234-5678-9013' });
  assert.equal(end.outcome.verdict, 'BAD');
  assert.ok(end.outcome.coinsDelta < 0);
});

/** Every message of the inbox at once (the DevPanel's fillInbox). */
const fillInbox = (server) => {
  while (deliverNext(server));
};

test('the inbox fills one by one once the player is in a world, and waits while it is full', async () => {
  let t = 0;
  const server = createMockServer({ storage: null, now: () => t });
  const api = createApi((req) => Promise.resolve(server.handle(req)));
  api.setToken((await api.guest({ nickname: 'Tester', locale: 'en' })).token);
  const I = CONFIG.mock.inbox;
  const pause = () => {
    server.tick(); // the pause starts
    t += Math.max(I.firstAfter[1], I.every[1]) * 1000;
    server.tick(); // and is over
  };
  pause();
  assert.equal((await api.inbox()).length, 0, 'nothing before the player is in a world');
  server.state.joinedAt = t;
  pause();
  assert.equal((await api.inbox()).length, 1);
  for (let i = 0; i < INBOX_MAX_OPEN + 2; i++) pause();
  const full = await api.inbox();
  assert.equal(full.length, INBOX_MAX_OPEN, 'no more while it is full');
  await api.inboxAction({ id: full.find((m) => !m.dialogueId).id, action: 'IGNORE' });
  pause();
  assert.equal((await api.inbox()).length, INBOX_MAX_OPEN + 1, 'one resolved, the next one comes');
});

test('an inbox scam: the outcome of the action, once', async () => {
  const { server, api } = await signedIn();
  fillInbox(server);
  const prince = (await api.inbox()).find((m) => m.id === 'inbox-prince');
  assert.equal('isScam' in prince, false); // the client never learns
  const o = await api.inboxAction({ id: prince.id, action: 'REPORT' });
  assert.equal(o.verdict, 'GOOD');
  await assert.rejects(api.inboxAction({ id: prince.id, action: 'REPORT' }), (e) => e.code === 'CONFLICT');
});

test('a purchase: price + VAT + fees = total, booked with the VAT', async () => {
  const { api } = await signedIn();
  const [offer] = await api.locationOffers({ id: 'krk-sukiennice' });
  const p = offer.price;
  assert.equal(p.vatAmount, Math.round(p.basePrice * TAX_RATES.VAT));
  assert.equal(p.total, p.basePrice + p.vatAmount + p.fees);
  const before = (await api.wallet()).coins;
  const { transaction } = await api.buyOffer({ id: offer.id });
  assert.equal(transaction.amount, -p.total);
  assert.equal(transaction.taxAmount, p.vatAmount);
  assert.equal((await api.wallet()).coins, before - p.total);
});

test('an overdue tax restricts the flight until it is paid with the late fee', async () => {
  const { server, api } = await signedIn();
  setTaxDebt(server, 300, true);
  const me = await api.me();
  assert.deepEqual(me.restrictions.sort(), ['NO_BOOST', 'NO_SKINS', 'SLOWED']);
  const taxes = await api.taxes();
  assert.equal(taxes.isOverdue, true);
  assert.ok(taxes.lateFee > 0);
  const paid = await api.payTaxes();
  assert.equal(paid.outcome.coinsDelta, -(taxes.taxDebt + taxes.lateFee));
  assert.deepEqual((await api.me()).restrictions, []);
});

test('loan offers for an amount, borrowing and repaying', async () => {
  const { api } = await signedIn();
  const offers = await api.loanOffers({ amount: 2500 });
  assert.deepEqual(offers.map((o) => o.lenderType), ['FAMILY', 'FRIEND', 'BANK', 'NON_BANK']);
  const bank = offers.find((o) => o.lenderType === 'BANK');
  const { loan } = await api.takeLoan({ offerId: bank.id });
  assert.equal(loan.principal, 2500);
  const { loan: after } = await api.repayLoan({ id: loan.id });
  assert.equal(after.remaining, loan.remaining - loan.schedule[0].amount);
});

test('crypto: the fee is charged on every trade', async () => {
  const { api } = await signedIn();
  const { assets } = await api.cryptoAssets();
  const buy = await api.cryptoTrade({ assetId: assets[0].id, side: 'BUY', qty: 1 });
  assert.ok(buy.outcome.coinsDelta < -assets[0].price + 1);
  await assert.rejects(api.cryptoTrade({ assetId: assets[0].id, side: 'SELL', qty: 5 }), (e) => e.code === 'VALIDATION');
});

test('a ring flight proof: a real flight counts, a teleport does not', async () => {
  const { server } = await signedIn();
  const c = (await createApi((req) => Promise.resolve(server.handle(req)), { token: server.state.token }).challenges({ worldId: 'krakow' })).find((x) => x.kind === 'RINGS');
  const token = 'run-test';
  server.state.challenges.runs = { [token]: { challengeId: c.id, startedAt: server.now() - 120_000 } };
  const samples = [];
  const ringTimesMs = [];
  let t = 0;
  let prev = { x: c.rings[0].position.x, y: c.rings[0].position.y, z: c.rings[0].position.z - 20 };
  for (const ring of c.rings) {
    const p = ring.position;
    const steps = Math.ceil(Math.hypot(p.x - prev.x, p.y - prev.y, p.z - prev.z) / 4); // 40 m/s at 10 samples a second
    for (let i = 1; i <= steps; i++) {
      t += 100;
      samples.push([t, prev.x + ((p.x - prev.x) * i) / steps, prev.y + ((p.y - prev.y) * i) / steps, prev.z + ((p.z - prev.z) * i) / steps]);
    }
    ringTimesMs.push(t);
    prev = p;
  }
  assert.equal(verifyProof(server, c, { timeMs: t, proof: { token, ringTimesMs, samples } }), true);
  const jump = samples.map(([ms, x, y, z], i) => (i === 3 ? [ms, x + 500, y, z] : [ms, x, y, z]));
  assert.equal(verifyProof(server, c, { timeMs: t, proof: { token, ringTimesMs, samples: jump } }), false);
  assert.equal(verifyProof(server, c, { timeMs: t, proof: { token: 'stolen', ringTimesMs, samples } }), false);
});

test('the arena: sign up, made-up people join, the countdown, then the prize of the stand-in match', async () => {
  const { server } = await signedIn();
  const sent = [];
  const peer = { send: (m) => sent.push(m) };
  server.attach(peer);
  server.receive(peer, { t: EVENTS.HELLO, token: server.state.token });
  server.receive(peer, { t: EVENTS.WORLD_JOIN, worldId: 'krakow' });
  await Promise.resolve();
  const last = () => sent.filter((m) => m.t === EVENTS.ARENA_STATE).at(-1);
  try {
    assert.equal(last().phase, 'IDLE', 'world:join brings the arena');
    server.receive(peer, { t: EVENTS.ARENA_JOIN, role: 'warden' });
    await Promise.resolve();
    assert.equal(last().phase, 'GATHERING');
    assert.equal(last().seats[0].role, 'warden');
    const arena = server.state.arenas.krakow;
    for (const w of arena.waiting) w.joinAt = w.readyAt = 0;
    arena.startsAt = 0;
    server.tick();
    const running = last();
    assert.equal(running.phase, 'RUNNING');
    assert.ok(running.matchId);
    assert.equal(running.seats.length, 1 + PEOPLE, 'the made-up people signed up');
    server.reportMatch(running.matchId, { won: true, goals: 1 });
    const prize = sent.find((m) => m.t === EVENTS.MATCH_PRIZE).transaction;
    assert.equal(prize.netAmount, prize.grossAmount - prize.taxAmount);
    assert.equal(prize.amount, prize.netAmount);
    assert.ok(sent.some((m) => m.t === EVENTS.NOTIFICATION && m.notification.kind === 'MATCH'));
    assert.equal(last().phase, 'IDLE');
  } finally {
    server.receive(peer, { t: EVENTS.WORLD_LEAVE });
  }
});

test('generated names read in the language of the moment', async () => {
  const { api } = await signedIn();
  const { TEXTS } = await import('../config.js');
  const words = (locale) => new Set(Object.values(TEXTS[locale].mock.nicknames).flat());
  const inLocale = (name, locale) => name.split(' ').every((w) => words(locale).has(w));
  const board = await api.leaderboard({ challengeId: 'krk-rings-wawel' });
  assert.ok(board.length && board.every((e) => inLocale(e.nickname, 'en')));
  await api.patchMe({ locale: 'cs' });
  const again = await api.leaderboard({ challengeId: 'krk-rings-wawel' });
  assert.ok(again.every((e) => inLocale(e.nickname, 'cs')));
  assert.ok(inLocale((await api.me()).publicNickname, 'cs'));
});

test('badges: reporting the airdrop earns one (it waits for the chain), a claim needs a Solana address', async () => {
  const { server, api } = await signedIn();
  fillInbox(server);
  assert.deepEqual((await api.badges()).earned, []);
  const airdrop = (await api.inbox()).find((m) => m.id === 'inbox-airdrop');
  await api.inboxAction({ id: airdrop.id, action: 'REPORT' });
  const { defs, earned } = await api.badges();
  assert.deepEqual(defs.map((d) => d.id), [...BADGE_IDS]);
  assert.deepEqual(earned.map((b) => [b.badgeId, b.status]), [['DRAINER_DODGER', 'PENDING']]);
  await assert.rejects(api.claimBadges({ address: 'my seed phrase' }), (e) => e.code === 'VALIDATION');
  const parent = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb';
  assert.equal((await api.claimBadges({ address: parent })).earned[0].claimedTo, parent);
});

test('badges: the transaction story only for a minted badge; the demo badge mints with the sample data', async () => {
  const { server, api } = await signedIn();
  await assert.rejects(api.badgeTransaction({ badgeId: 'DRAINER_DODGER' }), (e) => e.code === 'NOT_FOUND');
  mintDemoBadges(server);
  const [badge] = (await api.badges()).earned;
  assert.deepEqual([badge.badgeId, badge.status], ['DRAINER_DODGER', 'MINTED']);
  assert.equal((await api.badges()).sample, true, 'made-up signatures: no explorer links');
  const tx = await api.badgeTransaction({ badgeId: badge.badgeId });
  assert.equal(tx.signature, badge.signature);
  assert.deepEqual(tx.steps.map((s) => s.action), ['createIdempotent', 'mintTo']);
});
