import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SERVER_CONFIG } from '../../config.js';
import { minutes } from '../../lib/clock.js';
import { createTestServer, guest, call } from '../../test/helpers.js';
import { expectShape, expectShapes } from '../../test/shapes.js';

test('crypto: prices with history, buying and selling with fees, the market moves', async () => {
  const server = await createTestServer();
  const g = await guest(server);
  const api = (method, url, body) => call(server, method, url, { token: g.token, body });
  const market = (await api('GET', '/crypto/assets')).body.data;
  expectShapes(market.assets, 'CryptoAsset');
  assert.deepEqual(market.holdings, []);
  const skyc = market.assets.find((a) => a.symbol === 'SKYC');
  assert.equal(skyc.price, skyc.history[skyc.history.length - 1].price);

  const buy = (await api('POST', '/crypto/trade', { assetId: skyc.id, side: 'BUY', qty: 2 })).body.data;
  expectShape(buy.holding, 'CryptoHolding');
  expectShape(buy.transaction, 'Transaction');
  assert.deepEqual([buy.holding.qty, buy.holding.avgPrice], [2, skyc.price]);
  const amount = Math.round(2 * skyc.price);
  assert.equal(buy.outcome.coinsDelta, -(amount + Math.round(amount * SERVER_CONFIG.crypto.feeRate)));
  assert.equal((await api('POST', '/crypto/trade', { assetId: skyc.id, side: 'SELL', qty: 3 })).body.error.code, 'CONFLICT');
  const sell = (await api('POST', '/crypto/trade', { assetId: skyc.id, side: 'SELL', qty: 2 })).body.data;
  assert.equal(sell.holding.qty, 0);
  assert.equal(sell.outcome.lessonId, server.ctx.content.lessons.cryptoSell.lessonId);
  assert.ok(sell.outcome.coinsDelta < amount, 'the fee is paid twice when flipping');

  for (let i = 0; i < SERVER_CONFIG.crypto.historyLength; i++) {
    server.ctx.clock.advance(minutes(SERVER_CONFIG.crypto.stepMinutes));
    server.ctx.services.crypto.tick();
  }
  const after = (await api('GET', '/crypto/assets')).body.data.assets.find((a) => a.id === skyc.id);
  assert.equal(after.history.length, SERVER_CONFIG.crypto.historyLength);
  assert.ok(after.history.every((h) => h.price >= SERVER_CONFIG.crypto.minPrice));
  await server.close();
});
