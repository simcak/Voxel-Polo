// A websocket between the page and the mock server, in memory. The page end behaves like a browser WebSocket
// (readyState, send, close, addEventListener open | message | close); messages are JSON strings both ways.
const CONNECTING = 0;
const OPEN = 1;
const CLOSED = 3;

export class MockSocket {
  constructor(server) {
    this.readyState = CONNECTING;
    this.listeners = { open: new Set(), message: new Set(), close: new Set() };
    // The server end: what the server sends arrives here as a message event.
    this.peer = {
      send: (msg) => this.readyState === OPEN && queueMicrotask(() => this.dispatch('message', { data: JSON.stringify(msg) })),
      close: () => this.close(),
    };
    this.server = server;
    setTimeout(() => {
      if (this.readyState !== CONNECTING) return;
      this.readyState = OPEN;
      server.attach(this.peer);
      this.dispatch('open', {});
    });
  }

  addEventListener(type, fn) {
    this.listeners[type]?.add(fn);
  }

  removeEventListener(type, fn) {
    this.listeners[type]?.delete(fn);
  }

  dispatch(type, event) {
    for (const fn of this.listeners[type]) fn(event);
  }

  send(data) {
    if (this.readyState !== OPEN) return;
    const msg = JSON.parse(data);
    queueMicrotask(() => this.server.receive(this.peer, msg));
  }

  close() {
    if (this.readyState === CLOSED) return;
    const wasOpen = this.readyState === OPEN;
    this.readyState = CLOSED;
    if (wasOpen) this.server.detach(this.peer);
    this.dispatch('close', {});
  }
}
