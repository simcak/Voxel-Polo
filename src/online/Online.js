import { CONFIG } from '../config.js';
import { EVENTS } from '../../shared/src/events.js';
import { REALTIME, RIDER_MODES } from '../../shared/src/constants.js';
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
    this.shownOutcomes = new Set(); // dialogue sessions whose outcome was shown…
    this.pendingOutcomes = new Map(); // …and those waiting for the chat to show their last line
    this.myBids = new Map();        // auction id → the last bid this player placed (leading or outbid)
    this.moveTimer = 0;
    this.dayTime = null;            // the time of day of the world, as its snapshots say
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
      await this.signedIn(await this.api.me(undefined, { timeout: S.probeTimeout }));
    } catch (err) {
      this.stores.player.set({ status: err.code === 'UNAUTHORIZED' ? 'login' : 'offline' });
    }
  }

  /** Guest login: a nickname and a language, nothing real. */
  async login(nickname, locale) {
    const { token, player } = await this.api.guest({ nickname, locale });
    this.api.setToken(token);
    writeToken(this.source.kind, token);
    await this.signedIn(player, locale);
    return player;
  }

  /**
   * Signed in. The server words content in the language of the profile: when the page speaks another one (picked
   * offline, or on another device), the profile follows the page before anything is loaded.
   */
  async signedIn(profile, locale = this.game.settings.locale) {
    const synced = profile.locale === locale ? profile : await this.attempt(this.api.patchMe({ locale }));
    this.stores.player.set({ status: 'online', profile: synced ?? profile, error: null });
    this.realtime.use('world', { token: this.api.token, locale });
    this.refreshWallet();
  }

  /** The player's restrictions as the server last said (unpaid taxes). */
  get restrictions() {
    return this.profile?.restrictions ?? [];
  }

  setProfile(patch) {
    const profile = this.profile;
    if (profile) this.stores.player.set({ profile: { ...profile, ...patch } });
  }

  /** Runs an API call and reports a failure as a toast instead of throwing (UI actions that may just fail). */
  async attempt(promise) {
    try {
      return await promise;
    } catch (err) {
      this.events.emit('online:error', { error: err });
      return null;
    }
  }

  // ── The phone's data ──────────────────────────────────────────────────

  refreshPhone() {
    if (this.status !== 'online') return;
    this.refreshWallet();
    this.refreshInbox();
    this.refreshQuests();
  }

  async refreshInbox() {
    const messages = await this.attempt(this.api.inbox());
    if (messages) this.stores.inbox.set({ messages });
  }

  async refreshTransactions() {
    const transactions = await this.attempt(this.api.transactions());
    if (transactions) this.stores.wallet.set({ transactions });
  }

  async refreshQuests() {
    const quests = await this.attempt(this.api.quests());
    if (quests) this.stores.world.set({ quests });
  }

  async acceptQuest(id) {
    if (await this.attempt(this.api.acceptQuest({ id }))) this.refreshQuests();
  }

  async refreshBadges() {
    const book = await this.attempt(this.api.badges());
    if (book) this.stores.badges.set(book);
  }

  /** The minting transaction of an own badge, explained (BadgeTransaction), or null. */
  badgeTransaction(badgeId) {
    return this.attempt(this.api.badgeTransaction({ badgeId }));
  }

  /** Copies of the badges for the wallet of a parent or teacher (a public Solana address). */
  async claimBadges(address) {
    const book = await this.attempt(this.api.claimBadges({ address }));
    if (book) this.stores.badges.set(book);
    return book;
  }

  /** After coins changed: the wallet, its history and the quests (a decision can finish one). */
  afterMoney() {
    this.refreshWallet();
    this.refreshTransactions();
    this.refreshQuests();
  }

  /** Shows a DecisionOutcome and brings the money views up to date. */
  async showOutcome(outcome) {
    this.afterMoney();
    await this.game.outcome.show(outcome);
  }

  // ── The arena of the city ──────────────────────────────────────────────

  /** Signs up for the line-up as `role` (again: another role); during a match it takes over a bot. */
  arenaJoin(role) {
    this.realtime.send(EVENTS.ARENA_JOIN, { role });
  }

  arenaReady(ready) {
    this.realtime.send(EVENTS.ARENA_READY, { ready });
  }

  /** Out of the line-up, or out of the running match (a bot takes over). */
  arenaLeave() {
    this.realtime.send(EVENTS.ARENA_LEAVE);
  }

  // ── Dialogues with NPCs ───────────────────────────────────────────────

  /** A thread of the chat for a session: its title is the NPC's name as the city (or the server) says it. */
  addThread(session, title) {
    const { sessions, threads } = this.stores.dialogue.get();
    const known = threads.find((t) => t.id === session.id);
    const name = title ?? known?.title ?? session.npcName ?? this.npcName(session.npcId);
    this.stores.dialogue.set({
      sessions: { ...sessions, [session.id]: session },
      threads: [{ id: session.id, npcId: session.npcId, title: name }, ...threads.filter((t) => t.id !== session.id)],
    });
    if (session.status === 'FINISHED' && session.outcome && !this.shownOutcomes.has(session.id)) this.pendingOutcomes.set(session.id, session.outcome);
  }

  /** The chat has shown the last line of a finished conversation: now its outcome. */
  revealOutcome(sessionId) {
    const outcome = this.pendingOutcomes.get(sessionId);
    if (!outcome) return;
    this.pendingOutcomes.delete(sessionId);
    this.shownOutcomes.add(sessionId);
    this.showOutcome(outcome);
  }

  /** The name of an NPC as the player knows it: its place in the city, a conversation with it; never its id. */
  npcName(npcId) {
    return this.stores.world.get().pois.find((p) => p.kind === 'NPC' && p.refId === npcId)?.label
      ?? Object.values(this.stores.dialogue.get().sessions).find((s) => s.npcId === npcId)?.npcName
      ?? CONFIG.ui.chat.unknownSender;
  }

  /** Starts (or goes on with) the conversation of an NPC or a scenario. */
  async startDialogue({ npcId, scenarioId, title }) {
    const session = await this.attempt(this.api.startDialogue({ npcId, scenarioId }));
    if (session) this.addThread(session, title);
    return session;
  }

  async loadDialogue(id, title) {
    const session = await this.attempt(this.api.dialogue({ id }));
    if (session) this.addThread(session, title);
    return session;
  }

  async dialogueChoice(id, choiceId) {
    const session = await this.attempt(this.api.dialogueChoice({ id, choiceId }));
    if (session) this.addThread(session);
    return session;
  }

  /** Free text of the player; real personal data comes back as { blocked: true }. */
  async dialogueMessage(id, text) {
    try {
      const session = await this.api.dialogueMessage({ id, text });
      this.addThread(session);
      return session;
    } catch (err) {
      if (err.code === 'REAL_DATA_BLOCKED') return { blocked: true };
      this.events.emit('online:error', { error: err });
      return null;
    }
  }

  /** An action on a message; real personal data comes back as { blocked: true } (the app explains it). */
  async inboxAction(id, action, payload) {
    try {
      const outcome = await this.api.inboxAction({ id, action, payload: payload || undefined });
      const chat = this.stores.inbox.get().messages.find((m) => m.id === id)?.dialogueId;
      if (chat) {
        // Reporting or ignoring a chat ends its conversation: that outcome is this one.
        this.shownOutcomes.add(chat);
        this.loadDialogue(chat);
      }
      this.refreshInbox();
      await this.showOutcome(outcome);
      return { outcome };
    } catch (err) {
      if (err.code === 'REAL_DATA_BLOCKED') return { blocked: true };
      this.events.emit('online:error', { error: err });
      return null;
    }
  }

  async refreshWallet() {
    const wallet = await this.attempt(this.api.wallet());
    if (wallet) {
      this.stores.wallet.set({ wallet });
      this.setProfile({ restrictions: wallet.restrictions, taxDebt: wallet.taxDebt, coins: wallet.coins });
    }
  }

  /** The places, quests, shops, auctions and challenges of a world, when it is joined. */
  async loadWorld(worldId) {
    const [pois, quests, locations, auctions, challenges] = await Promise.all([
      this.api.pois({ worldId }), this.api.quests(), this.api.marketLocations({ worldId }), this.api.auctions({ worldId }), this.api.challenges({ worldId }),
    ].map((p) => this.attempt(p)));
    if (this.worldId !== worldId) return;
    this.stores.world.set({ pois: pois ?? [], quests: quests ?? [], locations: locations ?? [], auctions: auctions ?? [], challenges: challenges ?? [] });
  }

  // ── The shared world ──────────────────────────────────────────────────

  /** Server events of the world into the stores. */
  bindWorld() {
    const rt = this.realtime;
    const world = this.stores.world;
    rt.on(EVENTS.WORLD_ROSTER, ({ players }) => world.set({ roster: players }));
    rt.on(EVENTS.WORLD_SNAPSHOT, (snap) => {
      this.dayTime = snap.dt;
      this.events.emit('world:snapshot', snap);
    });
    rt.on(EVENTS.ARENA_STATE, (state) => world.set({ arena: state }));
    rt.on(EVENTS.EMOTE_RECEIVED, (e) => this.events.emit('world:emote', e));
    rt.on(EVENTS.WALLET_UPDATED, ({ wallet }) => {
      this.stores.wallet.set({ wallet });
      this.setProfile({ restrictions: wallet.restrictions, taxDebt: wallet.taxDebt, coins: wallet.coins });
    });
    rt.on(EVENTS.RESTRICTIONS_UPDATED, ({ restrictions }) => this.setProfile({ restrictions }));
    rt.on(EVENTS.INBOX_NEW, ({ message }) => {
      this.stores.inbox.set({ messages: [message, ...this.stores.inbox.get().messages.filter((m) => m.id !== message.id)] });
      this.events.emit('online:message', { message });
    });
    rt.on(EVENTS.NOTIFICATION, ({ notification }) => {
      this.events.emit('online:notification', { notification });
      this.afterMoney();
    });
    rt.on(EVENTS.MATCH_PRIZE, (prize) => {
      this.events.emit('online:matchPrize', prize);
      this.afterMoney();
    });
    rt.on(EVENTS.BADGE_UPDATED, ({ badge }) => {
      const badges = this.stores.badges;
      badges.set({ earned: [...badges.get().earned.filter((b) => b.badgeId !== badge.badgeId), badge] });
    });
    rt.on(EVENTS.AUCTION_UPDATED, ({ auction }) => {
      const list = world.get().auctions.filter((a) => a.id !== auction.id);
      if (auction.worldId === world.get().worldId) world.set({ auctions: [...list, auction] });
    });
  }

  /**
   * The world we should be in: the city of the shared world while signed in, whatever happens in it (riding around,
   * a match of its arena: the player stays a member of the world).
   */
  wantedWorld() {
    const g = this.game;
    return this.status === 'online' && g.shared && g.ctx.pitch?.region ? g.ctx.pitch.arena : null;
  }

  /** Every frame: joins and leaves the world as the game goes, and sends our own flight at REALTIME.moveHz. */
  update(dt) {
    const want = this.wantedWorld();
    if (want !== this.worldId) {
      if (this.worldId) this.realtime.send(EVENTS.WORLD_LEAVE);
      this.worldId = want;
      this.dayTime = null;
      this.stores.world.set({ worldId: want, roster: [], arena: null });
      if (want) {
        this.realtime.send(EVENTS.WORLD_JOIN, { worldId: want });
        this.loadWorld(want);
      }
    }
    const g = this.game;
    if (!this.worldId || g.sim !== g.localSim || !g.ctx.player) return; // a match of the server moves our rider there
    this.moveTimer -= dt;
    if (this.moveTimer > 0) return;
    this.moveTimer = 1 / REALTIME.moveHz;
    const p = g.ctx.player;
    const move = { p: [r2(p.pos.x), r2(p.pos.y), r2(p.pos.z)], r: [r2(p.yaw), r2(p.pitch)], v: [r2(p.vel.x), r2(p.vel.y), r2(p.vel.z)], m: RIDER_MODES.indexOf(p.mode) };
    if (p.mode !== 'fly') move.s = [r2(p.scooterPos.x), r2(p.scooterPos.y), r2(p.scooterPos.z), r2(p.scooterYaw)]; // others see where it stands
    this.realtime.send(EVENTS.PLAYER_MOVE, move);
  }

  signedOut() {
    if (this.status !== 'online') return;
    writeToken(this.source.kind, null);
    this.api.setToken(null);
    this.realtime.release('world');
    this.stores.player.set({ status: 'login', profile: null });
  }
}
