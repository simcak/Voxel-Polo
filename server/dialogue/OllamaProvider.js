// @ts-check
// A small language model through Ollama's HTTP API (`ollama serve`, OLLAMA_URL, OLLAMA_MODEL). It words NPC lines in
// their role and sorts free answers into the scenario's categories (JSON output). It is never trusted alone: see
// ResilientProvider below.
import { SERVER_CONFIG } from '../config.js';
import { fill, localize } from '../lib/text.js';

const D = SERVER_CONFIG.dialogue;
const ROLES = { NPC: 'assistant', PLAYER: 'user', SYSTEM: 'user' };

/** @typedef {import('./DialogueProvider.js').DialogueProvider} DialogueProvider */

/** @implements {DialogueProvider} */
export class OllamaProvider {
  /** @param {{ url: string, model: string, texts: any, fetchImpl?: typeof fetch, timeoutMs?: number }} o */
  constructor({ url, model, texts, fetchImpl = fetch, timeoutMs = D.timeoutMs }) {
    this.timeoutMs = timeoutMs;
    this.url = url.replace(/\/$/, '');
    this.model = model;
    this.texts = texts;
    this.fetch = fetchImpl;
  }

  async chat(messages, json = false) {
    const res = await this.fetch(`${this.url}/api/chat`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ model: this.model, stream: false, messages, options: { temperature: D.temperature }, ...(json ? { format: 'json' } : {}) }),
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    if (!res.ok) throw new Error(`ollama ${res.status}`);
    return (await res.json()).message?.content ?? '';
  }

  async npcReply(ctx, history) {
    const S = this.texts.slm;
    const system = fill(S.system, { npcName: ctx.npcName, npcRole: ctx.npcRole, language: localize(S.language, ctx.locale), maxChars: D.maxReplyChars });
    const past = history.slice(-D.historyMessages).map((m) => ({ role: ROLES[m.from], content: m.text }));
    return this.chat([{ role: 'system', content: system }, ...past, { role: 'user', content: fill(S.rephrase, { line: ctx.line }) }]);
  }

  async classifyAnswer(question, answer) {
    const categories = question.categories.map((c) => `${c.id} (${c.keywords.join(', ')})`).join('; ');
    const content = await this.chat([{ role: 'user', content: fill(this.texts.slm.classify, { prompt: question.prompt, answer, categories }) }], true);
    const out = JSON.parse(content);
    return { categoryId: String(out.categoryId ?? ''), confidence: Number(out.confidence) || 0 };
  }
}
