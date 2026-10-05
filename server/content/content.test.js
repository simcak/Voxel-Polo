import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SHOP_SPECIALIZATIONS } from '../../shared/src/constants.js';
import { SERVER_CONFIG } from '../config.js';
import { seconds } from '../lib/clock.js';
import { normalize } from '../lib/text.js';
import { apiAs, createTestServer, guest } from '../test/helpers.js';
import { loadContent } from './loader.js';

const content = loadContent();

test('every node of every scenario can be reached, every outcome is used', () => {
  for (const s of Object.values(content.scenarios)) {
    const seen = new Set();
    const walk = (id) => {
      if (seen.has(id)) return;
      seen.add(id);
      const n = s.nodes[id];
      for (const next of [...(n.choices ?? []).map((c) => c.next), ...(n.freeText?.categories ?? []).map((c) => c.next), n.freeText?.fallback]) if (next) walk(next);
    };
    walk(s.start);
    assert.deepEqual([...seen].sort(), Object.keys(s.nodes).sort(), `${s.id}: unreachable nodes`);
    const used = new Set(Object.values(s.nodes).map((n) => n.outcome).filter(Boolean));
    assert.deepEqual([...used].sort(), Object.keys(s.outcomes).sort(), `${s.id}: unused outcomes`);
  }
});

test('Kraków has a market place of every specialization and its own stories', () => {
  const specs = new Set(content.shops.filter((s) => s.worldId === 'krakow').map((s) => s.specialization));
  assert.deepEqual([...specs].sort(), [...SHOP_SPECIALIZATIONS].sort());
  for (const id of ['advisor-fake', 'advisor-good', 'pyramid', 'crypto-get-rich', 'logic-vat', 'logic-apr']) assert.ok(content.scenarios[id], id);
});

test('the SkyClub: answering where the money comes from finishes the quest', async () => {
  const server = await createTestServer();
  const g = await guest(server);
  const api = apiAs(server, g);
  const s = (await api('POST', '/dialogues', { npcId: 'skyclub-recruiter' })).body.data;
  await api('POST', `/dialogues/${s.id}/choice`, { choiceId: 'refuse' });
  const end = (await api('POST', `/dialogues/${s.id}/message`, { text: 'Ze vstupného nových členů, ne?' })).body.data;
  assert.equal(end.status, 'FINISHED');
  assert.equal(end.outcome.verdict, 'GOOD');
  assert.equal((await api('GET', '/quests')).body.data.find((q) => q.id === 'quest-skyclub').status, 'DONE');
  await server.close();
});

test('the other messages arrive one by one; the deepfake video opens its dialogue', async () => {
  const server = await createTestServer();
  const g = await guest(server);
  const api = apiAs(server, g);
  const { inbox } = server.ctx.services;
  const I = SERVER_CONFIG.inbox;
  const online = [g.player.id];
  let video = null;
  for (let i = 0; i < content.inbox.length + Object.keys(content.scenarios).length && !video; i++) {
    inbox.dripAll(online);
    server.ctx.clock.advance(seconds(Math.max(I.firstAfterSec[1], I.dripSec[1])));
    inbox.dripAll(online);
    inbox.dripAll(online); // one per pause, not two
    await new Promise((r) => setImmediate(r));
    const all = (await api('GET', '/inbox')).body.data;
    video = all.find((m) => m.kind === 'VIDEO_AD' && m.dialogueId);
    // Resolve what came (a chat by its dialogue later), so the inbox is never full.
    for (const m of all.filter((x) => !x.resolved && !x.dialogueId)) await api('POST', `/inbox/${m.id}/action`, { action: 'IGNORE' });
    for (const m of all.filter((x) => !x.resolved && x.dialogueId && x !== video)) await api('POST', `/inbox/${m.id}/action`, { action: m.availableActions[0] });
  }
  assert.ok(video, 'the video arrived');
  assert.equal(video.kind, 'VIDEO_AD');
  const d = (await api('GET', `/dialogues/${video.dialogueId}`)).body.data;
  assert.equal(d.scenarioId, 'crypto-get-rich', 'the video opened its dialogue when it arrived');
  assert.deepEqual(video.availableActions, ['REPORT'], 'the scenario has an end for reporting, not for ignoring');
  const done = (await api('POST', `/dialogues/${d.id}/choice`, { choiceId: 'report' })).body.data;
  assert.equal(done.outcome.verdict, 'GOOD');
  assert.equal((await api('GET', '/inbox')).body.data.find((m) => m.id === video.id).resolved, true);
  await server.close();
});

test('nothing the player sees before deciding gives a scam away', () => {
  const words = SERVER_CONFIG.content.giveawayWords;
  const seen = [
    // A genuine message may warn about scams in its body (a bank's security notice); a sender or subject never does.
    ...content.inbox.flatMap((t) => t.variants.flatMap((v) => [
      ['inbox sender', `${t.id}/${v.id}`, v.sender], ['inbox subject', `${t.id}/${v.id}`, v.subject],
      ...(t.isScam ? [['inbox body', `${t.id}/${v.id}`, v.body]] : []),
    ])),
    ...Object.values(content.scenarios).flatMap((s) => [
      ...(s.opening ? [['opening sender', s.id, s.opening.sender]] : []),
      ...Object.values(s.followUps ?? {}).map((m) => ['follow-up sender', s.id, m.sender]),
      ...Object.entries(s.nodes).flatMap(([id, n]) => (n.choices ?? []).map((c) => ['choice', `${s.id}.${id}.${c.id}`, c.label])),
    ]),
    ...content.npcs.map((n) => ['npc name', n.id, n.name]),
    ...content.pois.map((p) => ['place', p.id, p.label]),
    ...content.quests.flatMap((q) => [['quest title', q.id, q.title], ['quest summary', q.id, q.summary]]),
  ];
  const found = seen.flatMap(([what, id, text]) => Object.values(typeof text === 'object' ? text : { text })
    .filter((t) => words.some((w) => normalize(t).includes(w))).map((t) => `${what} ${id}: ${t}`));
  assert.deepEqual(found, []);
});

test('every genuine message has a right answer: an action whose verdict is GOOD', () => {
  const genuine = [
    ...content.inbox.filter((t) => !t.isScam).map((t) => [t.id, t]),
    ...Object.values(content.scenarios).flatMap((s) => Object.entries(s.followUps ?? {}).filter(([, m]) => !m.isScam).map(([k, m]) => [`${s.id}:${k}`, m])),
  ];
  const without = genuine.filter(([, m]) => !Object.values(m.actions ?? {}).some((o) => o.verdict === 'GOOD')).map(([id]) => id);
  assert.deepEqual(without, [], 'the right handling would read “could have gone better”');
});
