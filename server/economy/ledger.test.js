import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EVENTS } from '../../shared/src/events.js';
import { SERVER_CONFIG } from '../config.js';
import { AppError } from '../plugins/errors.js';
import { createTestServer, guest, call } from '../test/helpers.js';
import { expectShape, expectShapes } from '../test/shapes.js';

const START = SERVER_CONFIG.player.startingCoins;
const tick = () => new Promise((r) => setTimeout(r, 0));

test('a new guest starts with the starting capital as a transaction', async () => {
  const server = await createTestServer();
  const { token, player } = await guest(server);
  expectShape(player, 'Player');
  assert.equal(player.coins, START);
  const wallet = (await call(server, 'GET', '/wallet', { token })).body;
  expectShape(wallet.data, 'Wallet');
  expectShape(wallet.data.gameCard, 'GameCard');
  assert.match(wallet.data.gameCard.number, /^SKY-\d{4}-\d{4}-\d{4}-\d{4}$/);
  const txs = (await call(server, 'GET', '/wallet/transactions', { token })).body.data;
  expectShapes(txs, 'Transaction');
  assert.equal(txs[0].reasonCode, 'STARTING_BALANCE');
  assert.equal(txs[0].amount, START);
  await server.close();
});

test('the balance may reach zero but not go below it', async () => {
  const server = await createTestServer();
  const { player } = await guest(server);
  const { ledger, players } = server.ctx;
  ledger.apply(player.id, { amount: -START, reasonCode: 'PURCHASE', description: 'all of it' });
  assert.equal(players.get(player.id).coins, 0);
  assert.throws(() => ledger.apply(player.id, { amount: -1, reasonCode: 'PURCHASE', description: 'one more' }),
    (e) => e instanceof AppError && e.code === 'INSUFFICIENT_FUNDS');
  assert.equal(players.get(player.id).coins, 0);
  // A cost allowed to go negative (config.ledger.allowNegative).
  ledger.apply(player.id, { amount: -5, reasonCode: SERVER_CONFIG.ledger.allowNegative[0], description: 'fees' });
  assert.equal(players.get(player.id).coins, -5);
  await server.close();
});

test('several changes are atomic: one fails, none happen', async () => {
  const server = await createTestServer();
  const { player } = await guest(server);
  const { ledger, players, db } = server.ctx;
  const before = db.prepare('SELECT COUNT(*) FROM transactions').pluck().get();
  assert.throws(() => ledger.applyMany([
    { playerId: player.id, amount: -100, reasonCode: 'PURCHASE', description: 'price' },
    { playerId: player.id, amount: -START, reasonCode: 'VAT', description: 'too much' },
  ]), (e) => e.code === 'INSUFFICIENT_FUNDS');
  assert.equal(players.get(player.id).coins, START);
  assert.equal(db.prepare('SELECT COUNT(*) FROM transactions').pluck().get(), before);
  assert.throws(() => ledger.apply(player.id, { amount: 1.5, reasonCode: 'SALE', description: 'x' }), /whole numbers/);
  assert.throws(() => ledger.apply(player.id, { amount: 1, reasonCode: 'NOPE', description: 'x' }), /reason code/);
  await server.close();
});

test('wallet:updated goes to the player once per change, after the commit', async () => {
  const server = await createTestServer();
  const { player } = await guest(server);
  await tick();
  const sent = [];
  server.ctx.hub.sendToPlayer = (id, t, payload) => sent.push({ id, t, payload });
  server.ctx.ledger.applyMany([
    { playerId: player.id, amount: 10, reasonCode: 'SALE', description: 'a' },
    { playerId: player.id, amount: 20, reasonCode: 'SALE', description: 'b' },
  ]);
  assert.equal(sent.length, 0, 'not before the commit is over');
  await tick();
  assert.equal(sent.length, 1);
  assert.equal(sent[0].t, EVENTS.WALLET_UPDATED);
  expectShape(sent[0].payload.wallet, 'Wallet');
  assert.equal(sent[0].payload.wallet.coins, START + 30);
  await server.close();
});
