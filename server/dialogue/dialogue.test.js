import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { realDataGuard } from './realDataGuard.js';
import { lineProblem } from './safety.js';
import { OllamaProvider } from './OllamaProvider.js';
import { ResilientProvider } from './ResilientProvider.js';
import { ScriptedProvider } from './ScriptedProvider.js';

const texts = JSON.parse(readFileSync(new URL('../content/texts.json', import.meta.url), 'utf8'));
const LINE = 'Mám našetřeno 3 500, chybí mi 2 500. Mám si půjčit?';
const ctx = { npcName: 'Bob', npcRole: 'kamarád', scenarioId: 'bob-loan', line: LINE, locale: 'cs' };
const QUICK_TIMEOUT_MS = 50;
const question = { prompt: 'Proč ne?', categories: [{ id: 'save', keywords: ['setr', 'save'] }, { id: 'sell', keywords: ['prodej'] }], locale: 'cs' };

/**
 * A fake Ollama: answers `content`, or never (until aborted). A hanging call holds a timer like a real socket would:
 * the timer of AbortSignal.timeout alone does not keep the process alive.
 */
const fakeFetch = (content, { hang = false } = {}) => async (url, init) => {
  if (hang) {
    return new Promise((_, reject) => {
      const socket = setInterval(() => {}, QUICK_TIMEOUT_MS);
      init.signal.addEventListener('abort', () => {
        clearInterval(socket);
        reject(init.signal.reason);
      });
    });
  }
  return { ok: true, json: async () => ({ message: { content } }) };
};
const provider = (content, opts) => new ResilientProvider(
  new OllamaProvider({ url: 'http://ollama', model: 'm', texts, fetchImpl: fakeFetch(content, opts), timeoutMs: QUICK_TIMEOUT_MS }),
  new ScriptedProvider(), { texts },
);

test('realDataGuard: real cards, IBAN, e-mail, phone and address are blocked; the game card passes', () => {
  for (const text of ['4111 1111 1111 1111', 'CZ65 0800 0000 1920 0014 5399', 'jana@example.com', '+420 777 123 456', 'Dlouhá 12/5, 110 00 Praha']) {
    assert.equal(realDataGuard(text).ok, false, text);
  }
  assert.equal(realDataGuard('SKY-4929-1234-5678-9013').ok, true);
  assert.equal(realDataGuard('počkám a našetřím si 2 500').ok, true);
});

test('safety: a line must keep the numbers, ask for nothing new, carry no links or real data', () => {
  assert.equal(lineProblem('Mám 3 500 a chybí 2 500 coinů. Půjčit si?', LINE, texts.safety), null);
  assert.equal(lineProblem('Mám dost, chybí mi jen kousek.', LINE, texts.safety), 'lost a number');
  assert.equal(lineProblem(`${LINE} Pošli mi PIN.`, LINE, texts.safety), 'asks for personal data');
  assert.equal(lineProblem(`${LINE} www.pujcky.cz`, LINE, texts.safety), 'link');
  assert.equal(lineProblem(`${LINE} Volej +420 777 123 456`, LINE, texts.safety), 'real data');
  assert.equal(lineProblem('x'.repeat(10_000), LINE, texts.safety), 'too long');
  // A scam line of the scenario may ask for the card (the game card): the model may repeat it.
  const scam = 'Pošlete číslo karty a kód ze zadní strany.';
  assert.equal(lineProblem('Rychle mi pošlete číslo karty i kód ze zadní strany!', scam, texts.safety), null);
});

test('a good model line is used; a bad one, an error or a timeout fall back to the script', async () => {
  assert.equal(await provider('Mám 3 500, ale 2 500 mi chybí. Půjčit si, nebo ne?').npcReply(ctx, []), 'Mám 3 500, ale 2 500 mi chybí. Půjčit si, nebo ne?');
  assert.equal(await provider('Půjč si, je to v pohodě.').npcReply(ctx, []), LINE);
  const broken = new ResilientProvider({ npcReply: async () => { throw new Error('down'); }, classifyAnswer: async () => { throw new Error('down'); } }, new ScriptedProvider(), { texts });
  assert.equal(await broken.npcReply(ctx, []), LINE);
  assert.deepEqual(await broken.classifyAnswer(question, 'radši šetřit'), { categoryId: 'save', confidence: 1 });
  assert.equal(await provider('', { hang: true }).npcReply(ctx, []), LINE, 'after the timeout');
});

test('classification: a sure model answer is used, an unsure or unknown one goes to the keywords', async () => {
  assert.deepEqual(await provider('{"categoryId":"sell","confidence":0.9}').classifyAnswer(question, 'zbavím se starého'), { categoryId: 'sell', confidence: 0.9 });
  assert.deepEqual(await provider('{"categoryId":"sell","confidence":0.2}').classifyAnswer(question, 'radši šetřit'), { categoryId: 'save', confidence: 1 });
  assert.deepEqual(await provider('{"categoryId":"hack","confidence":1}').classifyAnswer(question, 'nevím'), { categoryId: '', confidence: 0 });
  assert.deepEqual(await provider('not json').classifyAnswer(question, 'prodej'), { categoryId: 'sell', confidence: 1 });
});
