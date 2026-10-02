import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SERVER_CONFIG } from '../../config.js';
import { taxIncome } from '../../economy/pricing.js';
import { loadContent } from '../../content/loader.js';
import { createTestServer, guest, call } from '../../test/helpers.js';
import { expectShape, expectShapes } from '../../test/shapes.js';

const START = SERVER_CONFIG.player.startingCoins;

async function setup(locale = 'cs') {
  const server = await createTestServer();
  const g = await guest(server, 'Tester', locale);
  const api = (method, url, body) => call(server, method, url, { token: g.token, body });
  return { server, ...g, api };
}

test('Bob: a choice path to the bank pays a taxed reward with alternative paths', async () => {
  const { server, api } = await setup();
  const start = await api('POST', '/dialogues', { npcId: 'bob' });
  assert.equal(start.status, 200);
  const s = start.body.data;
  expectShape(s, 'DialogueSession');
  expectShapes(s.messages, 'DialogueMessage');
  expectShapes(s.pendingChoices, 'DialogueChoice');
  assert.equal(s.status, 'ACTIVE');
  assert.equal(s.messages[0].from, 'NPC');

  await api('POST', `/dialogues/${s.id}/choice`, { choiceId: 'borrow' });
  const end = (await api('POST', `/dialogues/${s.id}/choice`, { choiceId: 'bank' })).body.data;
  assert.equal(end.status, 'FINISHED');
  assert.equal(end.pendingChoices, undefined);
  expectShape(end.outcome, 'DecisionOutcome');
  expectShapes(end.outcome.alternativePaths, 'AlternativePath');
  assert.deepEqual([end.outcome.grossAmount, end.outcome.taxAmount, end.outcome.netAmount], [200, 30, 170]);
  assert.equal(end.outcome.coinsDelta, 170);
  assert.equal(end.outcome.verdict, 'GOOD');

  const tx = (await api('GET', '/wallet/transactions')).body.data[0];
  assert.equal(tx.reasonCode, 'DECISION_REWARD');
  assert.deepEqual([tx.amount, tx.grossAmount, tx.taxAmount, tx.netAmount], [170, 200, 30, 170]);
  assert.equal((await api('GET', '/me')).body.data.coins, START + 170);

  // Played again: explained, but no coins.
  const again = (await api('POST', '/dialogues', { npcId: 'bob' })).body.data;
  await api('POST', `/dialogues/${again.id}/choice`, { choiceId: 'borrow' });
  const replay = (await api('POST', `/dialogues/${again.id}/choice`, { choiceId: 'bank' })).body.data;
  assert.equal(replay.outcome.coinsDelta, 0);
  assert.equal((await api('GET', '/me')).body.data.coins, START + 170);
  await server.close();
});

test('Bob: the open question is sorted by keywords; an unclear answer gets the hint', async () => {
  const { server, api } = await setup();
  const s = (await api('POST', '/dialogues', { npcId: 'bob' })).body.data;
  const why = (await api('POST', `/dialogues/${s.id}/choice`, { choiceId: 'dontBorrow' })).body.data;
  assert.equal(why.allowsFreeText, true);
  const hint = (await api('POST', `/dialogues/${s.id}/message`, { text: 'nevím, asi nic' })).body.data;
  assert.equal(hint.status, 'ACTIVE', 'no category: the fallback node');
  assert.ok(hint.pendingChoices.length > 0);
  // The other language works too, and so do diacritics.
  const s2 = (await api('POST', '/dialogues', { npcId: 'bob' })).body.data; // the active one is resumed
  assert.equal(s2.id, s.id);
  await api('POST', `/dialogues/${s.id}/choice`, { choiceId: 'sell' });
  const other = await setup('en');
  const t = (await other.api('POST', '/dialogues', { scenarioId: 'bob-loan' })).body.data;
  await other.api('POST', `/dialogues/${t.id}/choice`, { choiceId: 'dontBorrow' });
  const done = (await other.api('POST', `/dialogues/${t.id}/message`, { text: 'Brigáda o prázdninách!' })).body.data;
  assert.equal(done.status, 'FINISHED');
  assert.equal(done.outcome.lessonId, 'earn-more');
  await server.close();
  await other.server.close();
});

test('real personal data in an answer is refused, the game card passes and loses coins in the scam', async () => {
  const { server, api, player } = await setup();
  const s = (await api('POST', '/dialogues', { scenarioId: 'bank-scam' })).body.data;
  const first = s.pendingChoices.map((c) => c.id);
  assert.ok(first.length);
  // Walk to the node with the open question about the card.
  let cur = s;
  while (!cur.allowsFreeText) cur = (await api('POST', `/dialogues/${s.id}/choice`, { choiceId: cur.pendingChoices[0].id })).body.data;
  const real = await api('POST', `/dialogues/${s.id}/message`, { text: 'tady: 4111 1111 1111 1111' });
  assert.equal(real.status, 422);
  assert.equal(real.body.error.code, 'REAL_DATA_BLOCKED');
  const card = (await api('GET', '/wallet')).body.data.gameCard.number;
  const lost = (await api('POST', `/dialogues/${s.id}/message`, { text: `${card} 123` })).body.data;
  assert.equal(lost.status, 'FINISHED');
  assert.equal(lost.outcome.verdict, 'BAD');
  assert.equal(lost.outcome.coinsDelta, -800);
  assert.equal(server.ctx.players.get(player.id).coins, START - 800);
  await server.close();
});

test('a loss never takes more than the player has', async () => {
  const { server, api, player } = await setup();
  server.ctx.ledger.apply(player.id, { amount: -(START - 100), reasonCode: 'PURCHASE', description: 'spent' });
  const s = (await api('POST', '/dialogues', { scenarioId: 'bank-scam' })).body.data;
  let cur = s;
  while (!cur.pendingChoices?.some((c) => c.id === 'share')) cur = (await api('POST', `/dialogues/${s.id}/choice`, { choiceId: cur.pendingChoices[0].id })).body.data;
  const lost = (await api('POST', `/dialogues/${s.id}/choice`, { choiceId: 'share' })).body.data;
  assert.equal(lost.outcome.coinsDelta, -100);
  assert.equal(server.ctx.players.get(player.id).coins, 0);
  await server.close();
});

test('errors: unknown npc, unknown choice, someone else\'s dialogue', async () => {
  const { server, api } = await setup();
  assert.equal((await api('POST', '/dialogues', { npcId: 'nobody' })).body.error.code, 'NOT_FOUND');
  assert.equal((await api('POST', '/dialogues', {})).body.error.code, 'VALIDATION');
  const s = (await api('POST', '/dialogues', { npcId: 'bob' })).body.data;
  assert.equal((await api('POST', `/dialogues/${s.id}/choice`, { choiceId: 'nope' })).body.error.code, 'VALIDATION');
  const other = await guest(server, 'Other');
  assert.equal((await call(server, 'GET', `/dialogues/${s.id}`, { token: other.token })).body.error.code, 'NOT_FOUND');
  await server.close();
});

test('content: taxes of outcomes match pricing and alternative paths point to real outcomes', () => {
  const c = loadContent();
  for (const [id, s] of Object.entries(c.scenarios)) {
    const deltas = new Set(Object.values(s.outcomes).map((o) => (o.grossAmount ? taxIncome(o.grossAmount).net : o.coinsDelta)));
    for (const [key, o] of Object.entries(s.outcomes)) {
      if (o.grossAmount) {
        const t = taxIncome(o.grossAmount);
        assert.deepEqual([o.taxAmount, o.netAmount, o.coinsDelta], [t.tax, t.net, t.net], `${id}.${key}`);
      }
      for (const a of o.alternativePaths ?? []) assert.ok(deltas.has(a.coinsDelta), `${id}.${key}: alternative ${a.coinsDelta} is no outcome`);
    }
  }
});
