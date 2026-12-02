// Test helpers: a listening server on a free port, websocket clients that collect what they get.
import WebSocket from 'ws';
import { createServer } from '../app.js';

const WAIT_STEP_MS = 10;
const WAIT_LIMIT_MS = 3000;

/** A whole server on a free port of this computer (its clock runs; tests may tick it on themselves too). */
export async function startServer() {
  const server = createServer();
  const { port } = await server.listen(0, '127.0.0.1');
  return { ...server, port };
}

/** A page: a websocket client that says hello and collects messages. */
export async function page(server, hello = {}) {
  const ws = new WebSocket(`ws://127.0.0.1:${server.port}/ws`);
  const messages = [];
  ws.on('message', (data) => messages.push(JSON.parse(String(data))));
  await new Promise((resolve, reject) => {
    ws.once('open', resolve);
    ws.once('error', reject);
  });
  const client = {
    ws,
    messages,
    send: (msg) => ws.send(JSON.stringify(msg)),
    /** The first message (from `since`) matching `t` (and `test`). */
    waitFor: (t, test = () => true, since = 0) => waitUntil(() => messages.slice(since).find((m) => m.t === t && test(m))),
    /** The last message of type `t`. */
    last: (t) => messages.filter((m) => m.t === t).at(-1),
    close: () => ws.close(),
  };
  client.send({ t: 'hello', ...hello });
  client.you = (await client.waitFor('welcome')).you;
  return client;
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
