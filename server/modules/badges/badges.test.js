import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BADGE_IDS } from '../../../shared/src/constants.js';
import { SERVER_CONFIG } from '../../config.js';
import { NO_CHAIN } from '../../chain/index.js';
import { apiAs, createTestServer, guest } from '../../test/helpers.js';
import { expectShape, expectShapes } from '../../test/shapes.js';
import { triggers } from '../../../shared/src/badges.js';

const OWNER = 'So11111111111111111111111111111111111111112';
const PARENT = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb';

/** A chain that remembers what it minted; `failing` makes the next mints throw. */
function fakeChain() {
  const minted = [];
  return {
    minted,
    failing: false,
    enabled: true,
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
