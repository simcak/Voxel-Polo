// @ts-check
// Test helpers: a whole server on an in-memory database, websocket clients that collect what they get.
import WebSocket from 'ws';
import { createServer } from '../app.js';
import { MEMORY } from '../db/db.js';
import { createClock } from '../lib/clock.js';
import { seeded } from '../lib/random.js';
import { rollValues } from '../../shared/src/inboxPick.js';

export const TEST_SECRET = 'test-secret';
const SEED = 42;
const WAIT_STEP_MS = 10;
const WAIT_LIMIT_MS = 3000;

/** A server with an in-memory database, no cron jobs and a clock tests can move (and a fake chain of badges). */
export async function createTestServer({ listen = false, clock = createClock(), chain = undefined } = {}) {
  const server = await createServer({ dbPath: MEMORY, logger: false, jobs: false, clock, rnd: seeded(SEED), env: { JWT_SECRET: TEST_SECRET }, chain });
  if (listen) await server.listen(0, '127.0.0.1');
  return server;
}

/**
 * fastify.inject with JSON, an optional token, returning the parsed envelope and status.
 * @param {any} server @param {string} method @param {string} url @param {{ token?: string, body?: any }} [options]
 */
export async function call(server, method, url, { token, body } = {}) {
  const res = await server.app.inject({
    method,
    url: `/api${url}`,
    headers: token ? { authorization: `Bearer ${token}` } : {},
    ...(body !== undefined ? { payload: body } : {}),
  });
  return { status: res.statusCode, body: res.json() };
}

/** `call` as `g` (a guest): (method, url, body) → { status, body }. */
export const apiAs = (server, g) => (method, url, body) => call(server, method, url, { token: g.token, body });

/** A guest: its token and player. */
export async function guest(server, nickname = 'Tester', locale = 'cs') {
  const { body } = await call(server, 'POST', '/auth/guest', { body: { nickname, locale } });
  if (!body.ok) throw new Error(JSON.stringify(body));
  return body.data;
}

/** What fillInbox delivers: types of the content inbox (their first variant) and a chat that opens a scenario. */
export const FILL_INBOX = ['inbox-prince', 'inbox-parcel', 'bank-scam:opening', 'inbox-deepfake', 'inbox-advisor', 'inbox-bank-statement', 'inbox-airdrop'];

/** FILL_INBOX in a player's phone at once (instead of one by one), each number at its minimum: tests know the texts. */
export async function fillInbox(server, playerId) {
  const { inbox } = server.ctx.services;
  for (const id of FILL_INBOX) await inbox.deliver(playerId, id, rollValues(inbox.templates.get(id).vars, () => 0));
}

/** A websocket client of a listening server: collects messages, waits for one. */
export async function wsClient(server) {
  const { port } = server.app.server.address();
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
  const messages = [];
  ws.on('message', (data) => messages.push(JSON.parse(String(data))));
  await new Promise((resolve, reject) => {
    ws.once('open', resolve);
    ws.once('error', reject);
  });
  return {
    ws,
    messages,
    send: (msg) => ws.send(JSON.stringify(msg)),
    /** The first message (from `since`) matching `t` (and `test`). @param {string} t @param {(m: any) => boolean} [test] */
    async waitFor(t, test = () => true, since = 0) {
      return waitUntil(() => messages.slice(since).find((m) => m.t === t && test(m)));
    },
    of: (t) => messages.filter((m) => m.t === t),
    close: () => ws.close(),
  };
}

/** Polls `fn` until it returns something truthy. */
export async function waitUntil(fn, limitMs = WAIT_LIMIT_MS) {
  const end = Date.now() + limitMs;
  for (;;) {
    const value = fn();
    if (value) return value;
    if (Date.now() > end) throw new Error('waitUntil: timed out');
    await new Promise((r) => setTimeout(r, WAIT_STEP_MS));
  }
}
