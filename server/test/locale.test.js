// What the server wrote earlier reads in the language the player has now: ledger lines and scripted dialogue lines.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { apiAs, createTestServer, guest } from './helpers.js';

test('the ledger and a scripted dialogue follow the reader to another language', async () => {
  const server = await createTestServer();
  const g = await guest(server, 'Anna', 'cs');
  const api = apiAs(server, g);
  const { texts, content } = server.ctx;
  const start = (await api('GET', '/wallet/transactions')).body.data.find((t) => t.reasonCode === 'STARTING_BALANCE');
  assert.equal(start.description, texts.transactions.STARTING_BALANCE.cs);
  const bob = (await api('POST', '/dialogues', { npcId: 'bob' })).body.data;
  const first = content.scenarios[bob.scenarioId].nodes[content.scenarios[bob.scenarioId].start].npc;
  assert.equal(bob.messages.at(-1).text, first.cs);

  await api('PATCH', '/me', { locale: 'en' });
  const again = (await api('GET', '/wallet/transactions')).body.data.find((t) => t.id === start.id);
  assert.equal(again.description, texts.transactions.STARTING_BALANCE.en);
  const dialogue = (await api('GET', `/dialogues/${bob.id}`)).body.data;
  assert.equal(dialogue.messages.at(-1).text, first.en);
  assert.ok(dialogue.messages.every((m) => !('src' in m)), 'where a line came from stays on the server');
  await server.close();
});
