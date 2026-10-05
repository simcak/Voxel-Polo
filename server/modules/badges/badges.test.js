import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BADGE_IDS } from '../../../shared/src/constants.js';
import { SERVER_CONFIG } from '../../config.js';
import { NOT_GENUINE, mintedBadge, mintsOf, verifiedBadges } from '../../../shared/src/solanaRead.js';
import { isSolanaAddress, isSolanaSignature } from '../../../shared/src/realData.js';
import { NO_CHAIN } from '../../chain/index.js';
import { createSampleChain, sampleData } from '../../chain/sample.js';
import { apiAs, createTestServer, fillInbox, guest } from '../../test/helpers.js';
import { expectShape, expectShapes } from '../../test/shapes.js';
import { triggers } from '../../../shared/src/badges.js';

const OWNER = 'So11111111111111111111111111111111111111112';
const PARENT = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb';

const SAMPLE = sampleData();

/** A chain that remembers what it minted; `failing` makes the next mints throw. Its transactions are the sample one. */
function fakeChain() {
  const minted = [];
  return {
    minted,
    lookups: 0,
    failing: false,
    enabled: true,
    sample: false,
    issuer: SAMPLE.issuer,
    rpcUrl: 'https://rpc.invalid',
    async transaction() {
      this.lookups += 1;
      return SAMPLE.transaction;
    },
    mintOf: (id) => `mint-${id}`,
    ownerOf: () => OWNER,
    async mint(badgeId, owner) {
      if (this.failing) throw new Error('rpc down');
      minted.push({ badgeId, owner });
      return `sig-${minted.length}`;
    },
  };
}

async function setup(chain = fakeChain()) {
  const server = await createTestServer({ chain });
  const g = await guest(server);
  await fillInbox(server, g.player.id);
  return { server, chain, ...g, api: apiAs(server, g) };
}

const airdrop = async (api) => (await api('GET', '/inbox')).body.data.find((m) => m.subject.includes('airdrop') || m.subject.includes('Airdrop'));

test('a trigger matches its event with equal fields and lists', () => {
  assert.equal(triggers({ event: 'taxes:paid' }, 'taxes:paid', {}), true);
  assert.equal(triggers({ event: 'taxes:paid' }, 'auction:won', {}), false);
  assert.equal(triggers({ event: 'e', match: { verdict: 'GOOD', lessonId: ['x', 'y'] } }, 'e', { verdict: 'GOOD', lessonId: 'y' }), true);
  assert.equal(triggers({ event: 'e', match: { verdict: 'GOOD' } }, 'e', { verdict: 'BAD' }), false);
});

test('every badge of the contract is in the content; the book has none earned at first', async () => {
  const { server, api } = await setup();
  const book = (await api('GET', '/badges')).body.data;
  expectShapes(book.defs, 'BadgeDef');
  assert.deepEqual(book.defs.map((d) => d.id), [...BADGE_IDS]);
  assert.equal(book.defs[0].mint, `mint-${BADGE_IDS[0]}`);
  assert.deepEqual(book.earned, []);
  await server.close();
});

test('reporting the airdrop earns the badge once, the worker mints it; a bad choice earns nothing', async () => {
  const { server, chain, api } = await setup();
  const msg = await airdrop(api);
  assert.ok(msg, 'the airdrop is among the welcome messages');
  assert.equal((await api('POST', `/inbox/${msg.id}/action`, { action: 'REPORT' })).body.data.verdict, 'GOOD');
  let earned = (await api('GET', '/badges')).body.data.earned;
  assert.deepEqual(earned.map((b) => [b.badgeId, b.status]), [['DRAINER_DODGER', 'PENDING']]);
  assert.equal(await server.ctx.services.badges.mintPending(), 1);
  assert.equal(await server.ctx.services.badges.mintPending(), 0, 'minted once');
  earned = (await api('GET', '/badges')).body.data.earned;
  expectShape(earned[0], 'Badge');
  assert.deepEqual([earned[0].status, earned[0].owner, earned[0].signature], ['MINTED', OWNER, 'sig-1']);
  assert.deepEqual(chain.minted, [{ badgeId: 'DRAINER_DODGER', owner: OWNER }]);

  const other = await guest(server, 'Other');
  await fillInbox(server, other.player.id);
  const otherApi = apiAs(server, other);
  await otherApi('POST', `/inbox/${(await airdrop(otherApi)).id}/action`, { action: 'SHARE_DATA', payload: 'SKY-1234' });
  assert.deepEqual((await otherApi('GET', '/badges')).body.data.earned, []);
  await server.close();
});

test('a failed mint is tried again up to maxAttempts; a claim copies minted badges to a parent wallet', async () => {
  const { server, chain, api } = await setup();
  await api('POST', `/inbox/${(await airdrop(api)).id}/action`, { action: 'REPORT' });
  const badges = server.ctx.services.badges;
  chain.failing = true;
  assert.equal(await badges.mintPending(), 0);
  assert.equal((await api('GET', '/badges')).body.data.earned[0].status, 'FAILED');
  chain.failing = false;
  assert.equal(await badges.mintPending(), 1);

  assert.equal((await api('POST', '/badges/claim', { address: 'not-an-address' })).body.error.code, 'VALIDATION');
  const book = (await api('POST', '/badges/claim', { address: PARENT })).body.data;
  assert.equal(book.earned[0].claimedTo, PARENT);
  assert.equal(await badges.mintPending(), 1, 'the copy');
  assert.deepEqual(chain.minted.at(-1), { badgeId: 'DRAINER_DODGER', owner: PARENT });
  assert.equal(await badges.mintPending(), 0);

  chain.failing = true;
  await api('POST', '/badges/claim', { address: OWNER });
  for (let i = 0; i < SERVER_CONFIG.badges.maxAttempts + 1; i++) await badges.mintPending();
  assert.equal((await api('GET', '/badges')).body.data.earned[0].status, 'MINTED', 'a failed copy never undoes the badge');
  await server.close();
});

test('without a chain badges are earned and wait', async () => {
  const { server, api } = await setup(NO_CHAIN);
  await api('POST', `/inbox/${(await airdrop(api)).id}/action`, { action: 'REPORT' });
  assert.equal(await server.ctx.services.badges.mintPending(), 0);
  const book = (await api('GET', '/badges')).body.data;
  assert.equal(book.earned[0].status, 'PENDING');
  assert.equal(book.defs[0].mint, undefined);
  await server.close();
});

test('the metadata of a badge for wallets: JSON and a picture, no token needed', async () => {
  const { server } = await setup();
  const meta = await server.app.inject({ method: 'GET', url: `${SERVER_CONFIG.badges.metaPath}/SCAM_SPOTTER.json` });
  assert.equal(meta.json().symbol, 'SKYSCAM');
  const svg = await server.app.inject({ method: 'GET', url: `${SERVER_CONFIG.badges.metaPath}/SCAM_SPOTTER.svg` });
  assert.match(svg.headers['content-type'], /svg/);
  assert.equal((await server.app.inject({ method: 'GET', url: `${SERVER_CONFIG.badges.metaPath}/NOPE.json` })).statusCode, 404);
  await server.close();
});

test('verify: genuine only when the game issued it, it cannot move and the address holds it', () => {
  const accounts = SAMPLE.tokenAccounts;
  const mints = mintsOf(accounts).map((m) => SAMPLE.mints[m]);
  const [badge] = verifiedBadges(accounts, mints, SAMPLE.issuer);
  assert.deepEqual([badge.name, badge.genuine, badge.reason], ['Key Keeper', true, undefined]);
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const foreign = clone(mints);
  foreign[0].data.parsed.info.mintAuthority = OWNER;
  assert.equal(verifiedBadges(accounts, foreign, SAMPLE.issuer)[0].reason, 'OTHER_ISSUER');
  const movable = clone(mints);
  movable[0].data.parsed.info.extensions = movable[0].data.parsed.info.extensions.filter((e) => e.extension !== 'nonTransferable');
  assert.equal(verifiedBadges(accounts, movable, SAMPLE.issuer)[0].reason, 'TRANSFERABLE');
  const empty = clone(accounts);
  empty[0].account.data.parsed.info.tokenAmount.amount = '0';
  assert.equal(verifiedBadges(empty, mints, SAMPLE.issuer)[0].reason, 'NOT_HELD');
  assert.equal(verifiedBadges(accounts, [null, null], SAMPLE.issuer)[0].reason, 'NO_MINT');
  for (const r of ['NO_MINT', 'OTHER_ISSUER', 'TRANSFERABLE', 'NOT_HELD']) assert.ok(NOT_GENUINE.includes(r));
});

test('the transaction of a minted badge as a story, fetched from the chain once', async () => {
  const { server, chain, api } = await setup();
  await api('POST', `/inbox/${(await airdrop(api)).id}/action`, { action: 'REPORT' });
  assert.equal((await api('GET', '/badges/DRAINER_DODGER/transaction')).body.error.code, 'NOT_FOUND', 'not minted yet');
  await server.ctx.services.badges.mintPending();
  const tx = (await api('GET', '/badges/DRAINER_DODGER/transaction')).body.data;
  expectShape(tx, 'BadgeTransaction');
  assert.deepEqual([tx.feePayer, tx.feeLamports, tx.owner, tx.mint], [SAMPLE.issuer, SAMPLE.transaction.meta.fee, OWNER, 'mint-DRAINER_DODGER']);
  assert.deepEqual(tx.steps, [{ program: 'ATA', action: 'createIdempotent' }, { program: 'TOKEN_2022', action: 'mintTo' }]);
  await api('GET', '/badges/DRAINER_DODGER/transaction');
  assert.equal(chain.lookups, 1);
  const book = (await api('GET', '/badges')).body.data;
  assert.match(book.verifyUrl, /\/verify$/);
  assert.equal(book.sample, undefined, 'a real chain has real links');
  await server.close();
});

test('the verify page: the issuer, the shared scripts it runs; without a chain it says so', async () => {
  const { server } = await setup();
  const V = SERVER_CONFIG.badges.verifyPath;
  const get = (url) => server.app.inject({ method: 'GET', url });
  const html = (await get(`${V}?address=${OWNER}&lang=en`)).body;
  assert.ok(html.includes(SAMPLE.issuer) && html.includes('Verify SKYHOOP badges') && !html.includes('class="banner">SAMPLE DATA'));
  assert.match((await get(`${V}/solanaRead.js`)).headers['content-type'], /javascript/);
  assert.equal((await get(`${V}/config.js`)).statusCode, 404);
  await server.close();

  const none = await setup(NO_CHAIN);
  assert.ok((await none.server.app.inject({ method: 'GET', url: `${V}?lang=en` })).body.includes('class="banner">The server has no chain'));
  assert.equal((await none.api('GET', '/badges')).body.data.verifyUrl, undefined);
  await none.server.close();
});

test('the sample chain: one badge, verified; another one, both verified, each with its own transaction', async () => {
  const { server, api } = await setup(createSampleChain());
  const V = SERVER_CONFIG.badges.verifyPath;
  const rpc = async (method, params) => (await server.app.inject({ method: 'POST', url: `${V}/sample-rpc`, payload: { jsonrpc: '2.0', id: 1, method, params } })).json();
  /** What the verify page finds for an address: the names of its genuine badges. */
  const verify = async (owner) => {
    const accounts = (await rpc('getTokenAccountsByOwner', [owner])).result.value;
    const mints = mintsOf(accounts);
    return verifiedBadges(accounts, mints.length ? (await rpc('getMultipleAccounts', [mints])).result.value : [], SAMPLE.issuer)
      .filter((b) => b.genuine).map((b) => b.name);
  };
  const inbox = (await api('GET', '/inbox')).body.data;

  await api('POST', `/inbox/${(await airdrop(api)).id}/action`, { action: 'REPORT' });
  await server.ctx.services.badges.mintPending();
  const owner = (await api('GET', '/badges')).body.data.earned[0].owner;
  assert.deepEqual(await verify(owner), ['Key Keeper']);

  const prince = inbox.find((m) => m.subject.startsWith('DŮVĚRNÉ'));
  await api('POST', `/inbox/${prince.id}/action`, { action: 'REPORT' });
  await server.ctx.services.badges.mintPending();
  const earned = (await api('GET', '/badges')).body.data.earned;
  assert.equal(earned.length, 2);
  assert.deepEqual((await verify(owner)).sort(), ['Key Keeper', 'Scam Spotter']);

  const stories = await Promise.all(earned.map(async (b) => (await api('GET', `/badges/${b.badgeId}/transaction`)).body.data));
  assert.notEqual(stories[0].signature, stories[1].signature, 'a transaction of its own');
  assert.notEqual(stories[0].mint, stories[1].mint, 'a mint of its own');
  for (const [b, tx] of earned.map((b, i) => [b, stories[i]])) {
    assert.deepEqual(mintedBadge((await rpc('getTransaction', [b.signature])).result), { owner, mint: tx.mint }, 'its id leads to that badge');
  }
  assert.deepEqual(await verify(OWNER), [], 'nothing on an address that got no badge');
  assert.equal((await rpc('getTransaction', [OWNER])).result, null);
  assert.ok((await rpc('sendTransaction', [])).error);
  assert.ok((await server.app.inject({ method: 'GET', url: `${V}?lang=en` })).body.includes('class="banner">SAMPLE DATA'));
  assert.equal((await api('GET', '/badges')).body.data.sample, true, 'the game marks the sample links');
  await server.close();
});

test('an address and a transaction id are told apart', () => {
  assert.deepEqual([isSolanaAddress(SAMPLE.owner), isSolanaSignature(SAMPLE.owner)], [true, false]);
  assert.deepEqual([isSolanaAddress(SAMPLE.signature), isSolanaSignature(SAMPLE.signature)], [false, true]);
  assert.equal(mintedBadge({}), null);
});
