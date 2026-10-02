import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SERVER_CONFIG } from '../../config.js';
import { hours } from '../../lib/clock.js';
import { createTestServer, guest, call } from '../../test/helpers.js';
import { expectShape, expectShapes } from '../../test/shapes.js';
import { installmentsOf } from './service.js';

const L = SERVER_CONFIG.loans;
const FIXTURE = JSON.parse(readFileSync(new URL('../../../shared/fixtures/loanOffers.json', import.meta.url), 'utf8'));

async function setup() {
  const server = await createTestServer();
  const g = await guest(server);
  return { server, ...g, api: (method, url, body) => call(server, method, url, { token: g.token, body }) };
}

test('installments match the offers of the fixtures', () => {
  for (const o of FIXTURE) assert.equal(installmentsOf(o, o.amount).each, o.installment, o.id);
  const plan = installmentsOf(FIXTURE[0], 2500);
  assert.equal(plan.list.reduce((a, b) => a + b, 0), plan.total, 'the last installment takes the rounding');
});

test('offers of all four lenders, a loan with its schedule, repayment', async () => {
  const { server, api } = await setup();
  const offers = (await api('GET', '/loans/offers?amount=2500')).body.data;
  expectShapes(offers, 'LoanOffer');
  assert.deepEqual(offers.map((o) => o.lenderType).sort(), ['BANK', 'FAMILY', 'FRIEND', 'NON_BANK']);
  assert.equal((await api('GET', `/loans/offers?amount=${L.maxAmount + 1}`)).body.error.code, 'VALIDATION');
  const bank = offers.find((o) => o.lenderType === 'BANK');
  const before = (await api('GET', '/me')).body.data.coins;
  const taken = (await api('POST', '/loans', { offerId: bank.id })).body.data;
  expectShape(taken.loan, 'Loan');
  expectShape(taken.outcome, 'DecisionOutcome');
  assert.equal(taken.loan.principal, 2500);
  assert.equal(taken.loan.schedule.length, 6);
  assert.equal((await api('GET', '/me')).body.data.coins, before + 2500);
  const repaid = (await api('POST', `/loans/${taken.loan.id}/repay`, {})).body.data;
  assert.equal(repaid.loan.remaining, taken.loan.remaining - bank.installment);
  assert.equal(repaid.loan.schedule[0].amount, bank.installment, 'the schedule keeps the plan');
  assert.equal((await api('POST', `/loans/${taken.loan.id}/repay`, { amount: 1e6 })).body.error.code, 'VALIDATION');
  expectShapes((await api('GET', '/loans')).body.data, 'Loan');
  await server.close();
});

test('due installments: a standing order pays, without coins it is late with the lender\'s penalty', async () => {
  const { server, api, player } = await setup();
  const { ctx } = server;
  const quick = (await api('GET', '/loans/offers?amount=1000')).body.data.find((o) => o.lenderType === 'NON_BANK');
  const loan = (await api('POST', '/loans', { offerId: quick.id })).body.data.loan;
  // Spend everything, so the installment cannot be paid.
  const coins = ctx.players.get(player.id).coins;
  ctx.ledger.apply(player.id, { amount: -coins, reasonCode: 'PURCHASE', description: 'spent' });
  ctx.clock.advance(hours(quick.termDays * L.dayLengthHours) + 1);
  ctx.services.loans.checkDue();
  const late = (await api('GET', '/loans')).body.data.find((l) => l.id === loan.id);
  assert.equal(late.status, 'LATE');
  assert.equal(late.remaining, quick.installment + Math.round(quick.installment * L.lateFeeRate.NON_BANK));
  // With coins again, the next run pays it.
  ctx.ledger.apply(player.id, { amount: late.remaining, reasonCode: 'SALE', description: 'money' });
  ctx.services.loans.checkDue();
  assert.equal((await api('GET', '/loans')).body.data.find((l) => l.id === loan.id).status, 'PAID');
  await server.close();
});
