import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LATE_FEE_RATE, RESTRICTIONS } from '../../../shared/src/constants.js';
import { SERVER_CONFIG } from '../../config.js';
import { hours } from '../../lib/clock.js';
import { createTestServer, guest, call } from '../../test/helpers.js';
import { expectShape } from '../../test/shapes.js';

const T = SERVER_CONFIG.taxes;
const GROSS = 1000;
const TAX = 150;     // 15 % of GROSS

async function setup() {
  const server = await createTestServer();
  const g = await guest(server);
  return { server, ...g, api: (method, url, body) => call(server, method, url, { token: g.token, body }) };
}

test('withheld income: gross, tax and net on one transaction, no debt', async () => {
  const { server, api, player } = await setup();
  const r = server.ctx.payIncome(player.id, { gross: GROSS, reasonCode: 'MATCH_PRIZE', description: 'prize' });
  assert.deepEqual([r.transaction.amount, r.transaction.grossAmount, r.transaction.taxAmount, r.transaction.netAmount], [GROSS - TAX, GROSS, TAX, GROSS - TAX]);
  assert.equal((await api('GET', '/taxes')).body.data.taxDebt, 0);
  await server.close();
});

test('business income makes a liability; overdue: restrictions and late fees; paying clears them', async () => {
  const { server, api, player } = await setup();
  const { ctx } = server;
  ctx.payIncome(player.id, { gross: GROSS, reasonCode: T.liableReasons[0], description: 'revenue' });
  let taxes = (await api('GET', '/taxes')).body.data;
  expectShape(taxes, 'TaxState');
  assert.equal(taxes.taxDebt, TAX);
  assert.equal(taxes.isOverdue, false);
  assert.ok(taxes.dueAt);
  assert.equal((await api('GET', '/me')).body.data.taxDebt, TAX);

  assert.equal(ctx.services.taxes.checkOverdue(), 0, 'not due yet');
  ctx.clock.advance(hours(T.dueHours) + 1);
  assert.equal(ctx.services.taxes.checkOverdue(), 1);
  const fee = Math.round(TAX * LATE_FEE_RATE);
  taxes = (await api('GET', '/taxes')).body.data;
  assert.deepEqual([taxes.isOverdue, taxes.lateFee], [true, fee]);
  assert.deepEqual((await api('GET', '/me')).body.data.restrictions, [...RESTRICTIONS]);
  ctx.services.taxes.checkOverdue();
  assert.equal((await api('GET', '/taxes')).body.data.lateFee, fee, 'no second fee before lateFeeEveryHours');
  ctx.clock.advance(hours(T.lateFeeEveryHours));
  ctx.services.taxes.checkOverdue();
  assert.equal((await api('GET', '/taxes')).body.data.lateFee, 2 * fee);

  const coins = (await api('GET', '/me')).body.data.coins;
  const paid = (await api('POST', '/taxes/pay')).body.data;
  expectShape(paid.taxes, 'TaxState');
  expectShape(paid.outcome, 'DecisionOutcome');
  assert.equal(paid.outcome.coinsDelta, -(TAX + 2 * fee));
  const me = (await api('GET', '/me')).body.data;
  assert.deepEqual([me.coins, me.taxDebt, me.restrictions], [coins - TAX - 2 * fee, 0, []]);
  assert.equal((await api('POST', '/taxes/pay')).body.error.code, 'CONFLICT');
  await server.close();
});

test('the tax return shows income before and after tax', async () => {
  const { server, api, player } = await setup();
  server.ctx.payIncome(player.id, { gross: GROSS, reasonCode: 'MATCH_PRIZE', description: 'prize' });
  server.ctx.payIncome(player.id, { gross: GROSS, reasonCode: T.liableReasons[0], description: 'revenue' });
  const r = (await api('POST', '/taxes/return')).body.data;
  const amounts = r.taxes.breakdown.map((b) => b.amount);
  assert.deepEqual(amounts, [2 * GROSS, TAX, TAX, 2 * GROSS - 2 * TAX]);
  assert.equal(r.outcome.lessonId, 'tax-return');
  await server.close();
});
