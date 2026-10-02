import { CONFIG } from '../config.js';
import { EVENTS } from '../../shared/src/events.js';
import { REALTIME } from '../../shared/src/constants.js';
import { createApi } from '../net/api.js';
import { r2 } from '../net/protocol.js';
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
    this.worldId = null;            // the world joined (the arena id of the city)
    this.moveTimer = 0;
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
    this.realtime.onStatus((status) => status === 'open' && this.worldId && this.realtime.send(EVENTS.WORLD_JOIN, { worldId: this.worldId }));
    this.bindWorld();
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

  // ── The shared world ──────────────────────────────────────────────────

  /** Server events of the world into the stores. */
  bindWorld() {
    const rt = this.realtime;
    const world = this.stores.world;
    rt.on(EVENTS.WORLD_ROSTER, ({ players }) => world.set({ roster: players }));
    rt.on(EVENTS.WORLD_SNAPSHOT, (snap) => this.events.emit('world:snapshot', snap));
    rt.on(EVENTS.EMOTE_RECEIVED, (e) => this.events.emit('world:emote', e));
  }

  /** The world we should be in: flying over a city of the shared world while signed in. */
  wantedWorld() {
    const g = this.game;
    const flying = g.mode === 'online' && g.sim === g.localSim && g.sim.phase === 'roam' && !!g.ctx.player;
    return this.status === 'online' && flying ? g.ctx.pitch.arena : null;
  }

  /** Every frame: joins and leaves the world as the game goes, and sends our flight at REALTIME.moveHz. */
  update(dt) {
    const want = this.wantedWorld();
    if (want !== this.worldId) {
      if (this.worldId) this.realtime.send(EVENTS.WORLD_LEAVE);
      this.worldId = want;
      this.stores.world.set({ worldId: want, roster: [] });
      if (want) this.realtime.send(EVENTS.WORLD_JOIN, { worldId: want });
    }
    if (!this.worldId) return;
    this.moveTimer -= dt;
    if (this.moveTimer > 0) return;
    this.moveTimer = 1 / REALTIME.moveHz;
    const p = this.game.ctx.player;
    this.realtime.send(EVENTS.PLAYER_MOVE, { p: [r2(p.pos.x), r2(p.pos.y), r2(p.pos.z)], r: [r2(p.yaw), r2(p.pitch)], v: [r2(p.vel.x), r2(p.vel.y), r2(p.vel.z)] });
  }

  signedOut() {
    if (this.status !== 'online') return;
    writeToken(this.source.kind, null);
    this.api.setToken(null);
    this.realtime.release('world');
    this.stores.player.set({ status: 'login', profile: null });
  }
}
