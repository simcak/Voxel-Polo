import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SERVER_CONFIG } from '../../config.js';
import { createTestServer, guest, call } from '../../test/helpers.js';
import { expectShape, expectShapes } from '../../test/shapes.js';

const I = SERVER_CONFIG.inbox;

async function setup() {
  const server = await createTestServer();
  const g = await guest(server);
  return { server, ...g, api: (method, url, body) => call(server, method, url, { token: g.token, body }) };
}

test('a new player finds the welcome messages; whether they are scams never leaves the server', async () => {
  const { server, api } = await setup();
  const inbox = (await api('GET', '/inbox')).body.data;
  expectShapes(inbox, 'InboxMessage');
  assert.equal(inbox.length, I.welcome.length + I.welcomeScenarios.length);
  const chat = inbox.find((m) => m.kind === 'CHAT');
  assert.equal(chat.scenarioId, 'bank-scam', 'the chat that opens the bank scam points to its dialogue');
  assert.deepEqual(chat.availableActions, []);
  const times = inbox.map((m) => m.createdAt);
  assert.deepEqual(times, [...times].sort().reverse(), 'newest first');
  await server.close();
});

test('an action gives its DecisionOutcome once; real data in a reply is refused', async () => {
  const { server, api } = await setup();
  const inbox = (await api('GET', '/inbox')).body.data;
  const prince = inbox.find((m) => m.availableActions.includes('SHARE_DATA'));
  const refused = await api('POST', `/inbox/${prince.id}/action`, { action: 'SHARE_DATA', payload: 'IBAN CZ65 0800 0000 1920 0014 5399' });
  assert.equal(refused.body.error.code, 'REAL_DATA_BLOCKED');
  assert.equal((await api('POST', `/inbox/${prince.id}/action`, { action: 'INVEST' })).body.error.code, 'VALIDATION');
  const reported = (await api('POST', `/inbox/${prince.id}/action`, { action: 'REPORT' })).body.data;
  expectShape(reported, 'DecisionOutcome');
  assert.equal(reported.verdict, 'GOOD');
  assert.equal((await api('POST', `/inbox/${prince.id}/action`, { action: 'REPORT' })).body.error.code, 'CONFLICT');
  const after = (await api('GET', '/inbox')).body.data.find((m) => m.id === prince.id);
  assert.equal(after.resolved, true);
  assert.deepEqual(after.availableActions, []);
  await server.close();
});

test('reporting the bank scam: a message from the real bank, the chat resolved, the quest done', async () => {
  const { server, api } = await setup();
  const s = (await api('POST', '/dialogues', { scenarioId: 'bank-scam' })).body.data;
  let cur = s;
  while (!cur.pendingChoices?.some((c) => c.id === 'report')) cur = (await api('POST', `/dialogues/${s.id}/choice`, { choiceId: cur.pendingChoices[0].id })).body.data;
  const end = (await api('POST', `/dialogues/${s.id}/choice`, { choiceId: 'report' })).body.data;
  assert.equal(end.outcome.verdict, 'GOOD');
  const inbox = (await api('GET', '/inbox')).body.data;
  assert.equal(inbox[0].sender, 'Banka Wawel', 'the follow-up of the real bank is the newest message');
  assert.equal(inbox.find((m) => m.scenarioId === 'bank-scam').resolved, true);
  const quests = (await api('GET', '/quests')).body.data;
  expectShapes(quests, 'Quest');
  assert.equal(quests.find((q) => q.id === 'quest-bank-safety').status, 'DONE');
  await server.close();
});

test('quests: accept an available one; unknown is NOT_FOUND', async () => {
  const { server, api } = await setup();
  const quests = (await api('GET', '/quests')).body.data;
  const available = quests.find((q) => q.status === 'AVAILABLE');
  const accepted = (await api('POST', `/quests/${available.id}/accept`)).body.data;
  expectShape(accepted, 'Quest');
  assert.equal(accepted.status, 'ACTIVE');
  assert.equal((await api('POST', '/quests/nope/accept')).body.error.code, 'NOT_FOUND');
  await server.close();
});
