import { CONFIG } from '../config.js';
import { createApi } from '../net/api.js';
import { Realtime } from '../net/realtime.js';
import { openSource, pickSource } from '../net/source.js';
import { createStores } from '../store/index.js';

const S = CONFIG.server;

/** The guest tokens of this browser, one per kind of source (a mock token means nothing to a server). */
function readTokens() {
  try {
    return JSON.parse(localStorage.getItem(S.sessionKey) || '{}') || {};
  } catch {
    return {};
  }
}

function writeToken(kind, token) {
  try {
    const tokens = readTokens();
    if (token) tokens[kind] = token;
    else delete tokens[kind];
    localStorage.setItem(S.sessionKey, JSON.stringify(tokens));
  } catch {
    // storage blocked: the session lasts for this page
  }
}

/**
 * The online part of the game: where the data comes from (net/source.js), the REST API, the one realtime connection
 * and the session of the guest. Everything the server says lands in the stores (store/); the client only shows it.
 * Status: 'connecting' → 'login' (a server is there, nobody signed in) | 'online' | 'offline' (no server: Solo only).
 */
export class Online {
  constructor(game) {
    this.game = game;
    this.events = game.events;
    this.stores = createStores(game.events);
    this.source = pickSource();
    this.api = null;
    this.realtime = new Realtime(null);
    this.dev = null;
    this.stores.player.set({ source: this.source.kind, status: this.source.kind === 'offline' ? 'offline' : 'connecting' });
    this.ready = this.connect();
  }

  get status() {
    return this.stores.player.get().status;
  }

  get profile() {
    return this.stores.player.get().profile;
  }

  /** Opens the source and asks who we are: a stored token signs in again, a server without a session asks for one. */
  async connect() {
    const source = await openSource(this.source);
    this.dev = source.dev;
    this.realtime = new Realtime(source.openSocket);
    if (!source.request) {
      this.stores.player.set({ status: 'offline' });
      return;
    }
    const kind = this.source.kind;
    this.api = createApi(source.request, { token: readTokens()[kind] ?? null, onUnauthorized: () => this.signedOut() });
    try {
      this.signedIn(await this.api.me(undefined, { timeout: S.probeTimeout }));
    } catch (err) {
      this.stores.player.set({ status: err.code === 'UNAUTHORIZED' ? 'login' : 'offline' });
    }
  }

  /** Guest login: a nickname and a language, nothing real. */
  async login(nickname, locale) {
    const { token, player } = await this.api.guest({ nickname, locale });
    this.api.setToken(token);
    writeToken(this.source.kind, token);
    this.signedIn(player);
    return player;
  }

  signedIn(profile) {
    this.stores.player.set({ status: 'online', profile, error: null });
    this.realtime.use('world', { token: this.api.token });
  }

  signedOut() {
    if (this.status !== 'online') return;
    writeToken(this.source.kind, null);
    this.api.setToken(null);
    this.realtime.release('world');
    this.stores.player.set({ status: 'login', profile: null });
  }
}
