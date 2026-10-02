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
  const dialogue = (await api('GET', `/dialogues/${chat.dialogueId}`)).body.data;
  assert.equal(dialogue.scenarioId, 'bank-scam', 'the chat that opens the bank scam points to its dialogue');
  assert.equal(dialogue.status, 'ACTIVE');
  assert.ok(dialogue.messages.some((m) => m.from === 'NPC'), 'the fake adviser has written');
  assert.deepEqual(chat.availableActions, Object.keys(I.chatEndings));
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
  assert.equal(inbox.find((m) => m.dialogueId === s.id).resolved, true);
  const quests = (await api('GET', '/quests')).body.data;
  expectShapes(quests, 'Quest');
  assert.equal(quests.find((q) => q.id === 'quest-bank-safety').status, 'DONE');
  await server.close();
});

test('reporting or ignoring the chat in the inbox ends its dialogue there, once', async () => {
  for (const [action, nodeId] of Object.entries(I.chatEndings)) {
    const { server, api } = await setup();
    const chat = (await api('GET', '/inbox')).body.data.find((m) => m.dialogueId);
    const outcome = (await api('POST', `/inbox/${chat.id}/action`, { action })).body.data;
    expectShape(outcome, 'DecisionOutcome');
    const dialogue = (await api('GET', `/dialogues/${chat.dialogueId}`)).body.data;
    assert.equal(dialogue.status, 'FINISHED');
    assert.deepEqual(dialogue.outcome, outcome, `${action}: the outcome of ${nodeId}`);
    const after = (await api('GET', '/inbox')).body.data.find((m) => m.id === chat.id);
    assert.equal(after.resolved, true);
    assert.equal((await api('POST', `/inbox/${chat.id}/action`, { action })).body.error.code, 'CONFLICT');
    await server.close();
  }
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
