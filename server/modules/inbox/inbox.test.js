import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DIALOGUE_INBOX_ACTIONS, INBOX_KIND_ACTIONS, INBOX_MAX_OPEN } from '../../../shared/src/constants.js';
import { SERVER_CONFIG } from '../../config.js';
import { seconds } from '../../lib/clock.js';
import { FILL_INBOX, apiAs, createTestServer, fillInbox, guest } from '../../test/helpers.js';
import { expectShape, expectShapes } from '../../test/shapes.js';

const I = SERVER_CONFIG.inbox;

async function setup({ fill = true } = {}) {
  const server = await createTestServer();
  const g = await guest(server);
  if (fill) await fillInbox(server, g.player.id);
  return { server, ...g, api: apiAs(server, g) };
}

/** Lets the drip run `times` times, each after the longest pause; a dialogue a message opens starts in between. */
async function drip(server, online, times = 1) {
  for (let i = 0; i < times; i++) {
    server.ctx.services.inbox.dripAll(online); // the pause starts
    server.ctx.clock.advance(seconds(Math.max(I.firstAfterSec[1], I.dripSec[1])));
    server.ctx.services.inbox.dripAll(online); // and is over
    await new Promise((r) => setImmediate(r));
  }
}

test('messages arrive one by one to a player online, and stop while the inbox is full', async () => {
  const { server, api, player } = await setup({ fill: false });
  const count = async () => (await api('GET', '/inbox')).body.data.length;
  assert.equal(await count(), 0, 'a new player starts with an empty inbox');
  await drip(server, [], 3);
  assert.equal(await count(), 0, 'nothing to a player offline');
  server.ctx.services.inbox.dripAll([player.id]);
  assert.equal(await count(), 0, 'not at once');
  await drip(server, [player.id]);
  assert.equal(await count(), 1, 'the first one after the pause');
  await drip(server, [player.id], INBOX_MAX_OPEN + 2);
  assert.equal(await count(), INBOX_MAX_OPEN, 'no more while the inbox is full');
  const [last] = (await api('GET', '/inbox')).body.data;
  await api('POST', `/inbox/${last.id}/action`, { action: 'IGNORE' });
  await drip(server, [player.id]);
  assert.equal(await count(), INBOX_MAX_OPEN + 1, 'resolving one lets the next one come');
  await server.close();
});

test('the first messages; whether they are scams never leaves the server', async () => {
  const { server, api } = await setup();
  const inbox = (await api('GET', '/inbox')).body.data;
  expectShapes(inbox, 'InboxMessage');
  assert.equal(inbox.length, FILL_INBOX.length);
  const chat = inbox.find((m) => m.kind === 'CHAT');
  const dialogue = (await api('GET', `/dialogues/${chat.dialogueId}`)).body.data;
  assert.equal(dialogue.scenarioId, 'bank-scam', 'the chat that opens the bank scam points to its dialogue');
  assert.equal(dialogue.status, 'ACTIVE');
  assert.ok(dialogue.messages.some((m) => m.from === 'NPC'), 'the fake adviser has written');
  assert.deepEqual(chat.availableActions, DIALOGUE_INBOX_ACTIONS);
  for (const m of inbox.filter((x) => !x.dialogueId)) assert.deepEqual(m.availableActions, INBOX_KIND_ACTIONS[m.kind], `${m.sender}: the buttons of its kind`);
  await server.close();
});

test('an action gives its DecisionOutcome once; real data in a reply is refused', async () => {
  const { server, api } = await setup();
  const inbox = (await api('GET', '/inbox')).body.data;
  const prince = inbox.find((m) => m.availableActions.includes('SHARE_DATA'));
  const refused = await api('POST', `/inbox/${prince.id}/action`, { action: 'SHARE_DATA', payload: 'IBAN CZ65 0800 0000 1920 0014 5399' });
  assert.equal(refused.body.error.code, 'REAL_DATA_BLOCKED');
  assert.equal((await api('POST', `/inbox/${prince.id}/action`, { action: 'DANCE' })).body.error.code, 'VALIDATION');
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

test('an action the template has no outcome for gets the lesson for a scam or a genuine message', async () => {
  const { server, api } = await setup();
  const { content } = server.ctx;
  const inbox = (await api('GET', '/inbox')).body.data;
  const template = (m) => server.ctx.services.inbox.templates.get(server.ctx.db.prepare('SELECT template_id FROM inbox_messages WHERE id = ?').pluck().get(m.id));
  const genuine = inbox.find((m) => !m.dialogueId && !template(m).isScam && m.availableActions.some((a) => !template(m).actions[a]));
  const action = genuine.availableActions.find((a) => !template(genuine).actions[a]);
  const outcome = (await api('POST', `/inbox/${genuine.id}/action`, { action })).body.data;
  expectShape(outcome, 'DecisionOutcome');
  assert.equal(outcome.lessonId, content.lessons.inboxFallback[action].genuine.lessonId);
  await server.close();
});

test('every player gets a mix of their own: about as many scams as genuine messages, no variant twice', async () => {
  const server = await createTestServer();
  const { inbox } = server.ctx.services;
  const firstTen = async (name) => {
    const { player } = await guest(server, name);
    for (let i = 0; i < 10; i++) await inbox.deliver(player.id, ...Object.values(inbox.next(player.id)));
    return server.ctx.db.prepare('SELECT template_id FROM inbox_messages WHERE player_id = ? ORDER BY rowid').pluck().all(player.id);
  };
  const [a, b] = [await firstTen('Ada'), await firstTen('Bob')];
  assert.notDeepEqual(a, b, 'two players, two mixes');
  for (const ids of [a, b]) {
    // The chats that open a scenario come on their own turn (inbox.openings); the mix is the rest.
    const variants = ids.filter((id) => inbox.templates.get(id).typeId);
    const scams = variants.filter((id) => inbox.templates.get(id).isScam).length;
    assert.ok(Math.abs(scams - variants.length / 2) <= 1, `${scams} scams of ${variants.length}`);
    assert.equal(new Set(variants).size, variants.length, 'no variant twice');
  }
  await server.close();
});

test('the numbers of a message: rolled when it comes, the same in its text and in its outcome', async () => {
  const { server, api, player } = await setup({ fill: false });
  const { inbox } = server.ctx.services;
  const type = server.ctx.content.inbox.find((t) => Object.values(t.actions).some((o) => typeof o.coinsDelta === 'string'));
  const [action, def] = Object.entries(type.actions).find(([, o]) => typeof o.coinsDelta === 'string');
  const name = def.coinsDelta.replace('-', '');
  const { min, max } = type.vars[name];
  await inbox.deliver(player.id, `${type.id}/${type.variants[0].id}`, { ...Object.fromEntries(Object.entries(type.vars).map(([k, v]) => [k, v.min])), [name]: max });
  const [m] = (await api('GET', '/inbox')).body.data;
  assert.ok(m.body.includes(new Intl.NumberFormat('cs').format(max)) || !type.variants[0].body.cs.includes(`{${name}}`), 'the body shows the number');
  const outcome = (await api('POST', `/inbox/${m.id}/action`, { action })).body.data;
  assert.equal(Math.abs(outcome.coinsDelta), max, `${action} costs the number of the message (${min}–${max})`);
  await server.close();
});
