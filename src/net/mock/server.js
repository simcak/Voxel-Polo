// The mock server: a stand-in for server/ on top of shared/fixtures, inside the page (development builds only).
// It answers the REST endpoints of the contract with ApiResponse envelopes and speaks the realtime events, so the game
// runs against it exactly as against the real server. Like the server, it alone changes coins, taxes and results.
import { CONFIG, TEXTS } from '../../config.js';
import { ALL_ENDPOINTS } from '../api.js';
import { EVENTS } from '../../../shared/src/events.js';
import { DEFAULT_LOCALE, RESTRICTIONS, TAX_RATES } from '../../../shared/src/constants.js';
import { fmt } from '../../core/format.js';
import { STATE_VERSION, gameHours, seedState } from './state.js';
import { nameOf } from './routes/profile.js';

const M = CONFIG.mock;

export class MockError extends Error {
  constructor(code, message = '') {
    super(message || code);
    this.code = code;
  }
}

const safeStorage = () => {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
};

export class MockServer {
  /**
   * storage: where the state is kept (localStorage, null for none); random: 0..1 source (tests pass a seeded one);
   * now: the clock in ms.
   */
  constructor({ storage = M.persist ? safeStorage() : null, random = Math.random, now = () => Date.now() } = {}) {
    this.storage = storage;
    this.random = random;
    this.clock = now;
    this.routes = new Map();
    this.matchers = Object.entries(ALL_ENDPOINTS).map(([name, ep]) => ({
      name,
      method: ep.method,
      re: new RegExp(`^${CONFIG.server.apiPath}${ep.path.replace(/:(\w+)/g, '(?<$1>[^/?]+)')}$`),
    }));
    this.peers = new Set();
    this.events = new Map();       // client event → handler(peer, payload)
    this.tickers = [];
    this.scenarioHooks = [];       // fn(session) when a dialogue reaches its outcome
    this.settleHooks = [];         // fn(template) when an outcome is settled (badges)
    this.state = this.load() ?? seedState(this.now());
  }

  // ── Time, ids, storage ──────────────────────────────────────────────────

  now() {
    return this.clock();
  }

  iso(ms = this.now()) {
    return new Date(ms).toISOString();
  }

  hours(h) {
    return gameHours(h);
  }

  id(prefix) {
    this.state.seq += 1;
    return `${prefix}-${this.state.seq.toString(36)}`;
  }

  pick(list) {
    return list[Math.floor(this.random() * list.length)];
  }

  between([a, b]) {
    return a + this.random() * (b - a);
  }

  load() {
    try {
      const saved = JSON.parse(this.storage?.getItem(M.storageKey) ?? 'null');
      return saved?.v === STATE_VERSION ? saved : null;
    } catch {
      return null;
    }
  }

  save() {
    try {
      this.storage?.setItem(M.storageKey, JSON.stringify(this.state));
    } catch {
      // storage full or blocked: the mock lasts for this page only
    }
  }

  reset() {
    this.state = seedState(this.now());
    this.save();
  }

  // ── Language ────────────────────────────────────────────────────────────

  get locale() {
    return this.state.player.locale ?? DEFAULT_LOCALE;
  }

  /** A localized fixture text ({ cs, en }) in the player's language; plain strings pass through. */
  loc(text, locale = this.locale) {
    if (text == null) return '';
    if (typeof text !== 'object') return String(text);
    return text[locale] ?? text[DEFAULT_LOCALE] ?? '';
  }

  /** A text of the mock in every language, from CONFIG texts (mock.texts) with {vars}. */
  both(key, vars = {}) {
    return Object.fromEntries(Object.entries(TEXTS).map(([id, T]) => {
      const values = Object.fromEntries(Object.entries(vars).map(([k, v]) => [k, this.loc(v, id)]));
      return [id, fmt(T.mock.texts[key] ?? key, values)];
    }));
  }

  // ── REST ────────────────────────────────────────────────────────────────

  route(name, handler) {
    this.routes.set(name, handler);
  }

  /** A REST call as the transport of net/api.js hands it over: answers after a realistic delay. */
  async request(req) {
    await new Promise((resolve) => setTimeout(resolve, this.between(M.latency) * 1000));
    return this.handle(req);
  }

  /** A REST call without the delay: `{ method, path, body, headers }` → ApiResponse. */
  handle({ method, path, body = {}, headers = {} }) {
    const [pathname, search = ''] = path.split('?');
    const match = this.matchers.find((m) => m.method === method && m.re.test(pathname));
    if (!match || !this.routes.has(match.name)) return { ok: false, error: { code: 'NOT_FOUND', message: path } };
    const params = { ...match.re.exec(pathname).groups };
    for (const k of Object.keys(params)) params[k] = decodeURIComponent(params[k]);
    const query = Object.fromEntries(new URLSearchParams(search));
    try {
      if (match.name !== 'guest') this.authorize(headers.Authorization);
      const data = this.routes.get(match.name)({ params, query, body: body ?? {} });
      this.save();
      return { ok: true, data };
    } catch (err) {
      if (err instanceof MockError) return { ok: false, error: { code: err.code, message: err.message } };
      console.error(err);
      return { ok: false, error: { code: 'INTERNAL', message: String(err?.message ?? err) } };
    }
  }

  authorize(header) {
    if (!this.state.token || header !== `Bearer ${this.state.token}`) throw new MockError('UNAUTHORIZED');
  }

  // ── Realtime ────────────────────────────────────────────────────────────

  on(type, handler) {
    this.events.set(type, handler);
  }

  attach(peer) {
    peer.authed = false;
    this.peers.add(peer);
  }

  detach(peer) {
    this.peers.delete(peer);
    this.events.get('disconnect')?.(peer);
  }

  receive(peer, msg) {
    const { t, ...payload } = msg ?? {};
    if (t === EVENTS.HELLO) {
      peer.authed = !!this.state.token && payload.token === this.state.token;
      return;
    }
    if (!peer.authed) return;
    this.events.get(t)?.(peer, payload);
  }

  /** Sends a server event to every signed-in connection (or the given ones). */
  emit(type, payload = {}, peers = this.peers) {
    for (const peer of peers) if (peer.authed) peer.send({ t: type, ...payload });
  }

  notify(kind, titleKey, bodyKey, vars = {}, refId) {
    const notification = { kind, title: this.loc(this.both(titleKey, vars)), body: this.loc(this.both(bodyKey, vars)) };
    if (refId) notification.refId = refId;
    this.emit(EVENTS.NOTIFICATION, { notification });
  }

  // ── Ticks ───────────────────────────────────────────────────────────────

  onTick(fn) {
    this.tickers.push(fn);
  }

  start() {
    this.interval = setInterval(() => this.tick(), M.tick * 1000);
  }

  stop() {
    clearInterval(this.interval);
  }

  tick() {
    for (const fn of this.tickers) fn(this.now());
    this.save();
  }

  // ── Money: the ledger, taxes, outcomes ──────────────────────────────────

  restrictions() {
    return this.state.taxes.overdue ? [...RESTRICTIONS] : [];
  }

  taxDebt() {
    return this.state.taxes.taxDebt + this.state.taxes.lateFee;
  }

  /** The generated name others see, in the current language. */
  get publicName() {
    const seed = this.state.player.publicSeed;
    return seed ? nameOf(this, seed) : '';
  }

  playerOut() {
    const { publicSeed, ...player } = this.state.player;
    return { ...player, publicNickname: this.publicName, taxDebt: this.taxDebt(), restrictions: this.restrictions() };
  }

  /** The game card carries the generated name in capitals without diacritics (like the server's). */
  walletOut() {
    const name = this.publicName.normalize('NFD').replace(/\p{M}/gu, '').toUpperCase();
    const gameCard = { ...this.state.card, ...(name ? { holder: name } : {}) };
    return { coins: this.state.player.coins, taxDebt: this.taxDebt(), restrictions: this.restrictions(), gameCard };
  }

  txOut(tx) {
    return { ...tx, description: this.loc(tx.description) };
  }

  pushWallet() {
    this.emit(EVENTS.WALLET_UPDATED, { wallet: this.walletOut() });
  }

  /** Income tax withheld from a gross amount (the server rounds; so does its stand-in). */
  taxed(gross) {
    const taxAmount = Math.round(gross * TAX_RATES.INCOME);
    return { grossAmount: gross, taxAmount, netAmount: gross - taxAmount };
  }

  /** A price: base + VAT + fees = total. */
  price(basePrice, fees, vatKind = 'VAT') {
    const vatRate = TAX_RATES[vatKind];
    const vatAmount = Math.round(basePrice * vatRate);
    return { basePrice, vatRate, vatAmount, fees, total: basePrice + vatAmount + fees };
  }

  /**
   * Books a change of coins: one ledger line with a reason, a localized description and for taxed income its gross,
   * tax and net amounts. Refuses what the wallet cannot pay.
   */
  book({ amount, type, reasonCode, description, grossAmount, taxAmount, netAmount }) {
    if (amount < 0 && this.state.player.coins + amount < 0) throw new MockError('INSUFFICIENT_FUNDS');
    const tx = { id: this.id('tx'), amount, type, reasonCode, description, createdAt: this.iso() };
    if (grossAmount !== undefined) Object.assign(tx, { grossAmount, taxAmount, netAmount });
    this.state.player.coins += amount;
    this.state.ledger.unshift(tx);
    this.pushWallet();
    return tx;
  }

  /** Throws when the player cannot pay `amount`. */
  afford(amount) {
    if (this.state.player.coins < amount) throw new MockError('INSUFFICIENT_FUNDS');
  }

  /**
   * A DecisionOutcome from a fixture template (scenario outcome, inbox action, lessons.json) in the player's language,
   * {vars} filled in. `amounts` overrides the coins of the template.
   */
  outcome(template, vars = {}, amounts = {}) {
    const fill = (text) => fmt(this.loc(text), Object.fromEntries(Object.entries(vars).map(([k, v]) => [k, this.loc(v)])));
    const o = {
      coinsDelta: template.coinsDelta ?? 0,
      verdict: template.verdict,
      lessonId: template.lessonId,
      title: fill(template.title),
      explanation: fill(template.explanation),
      alternativePaths: (template.alternativePaths ?? []).map((p) => ({
        choiceLabel: fill(p.choiceLabel), outcomeSummary: fill(p.outcomeSummary), coinsDelta: p.coinsDelta,
      })),
      ...amounts,
    };
    for (const k of ['grossAmount', 'taxAmount', 'netAmount']) if (o[k] === undefined && template[k] !== undefined) o[k] = template[k];
    return o;
  }

  /**
   * Books the coins of an outcome template (positive: income with the tax withheld as the template says; negative: a
   * loss) and returns the outcome. `title` of the template describes the ledger line.
   */
  settle(template, vars = {}, { type } = {}) {
    for (const fn of this.settleHooks) fn(template);
    const o = this.outcome(template, vars);
    if (o.coinsDelta !== 0) {
      const description = Object.fromEntries(Object.keys(TEXTS).map((id) => [id, this.loc(template.title, id)]));
      const gross = o.grossAmount !== undefined ? { grossAmount: o.grossAmount, taxAmount: o.taxAmount, netAmount: o.netAmount } : {};
      this.book({ amount: o.coinsDelta, type: type ?? (o.coinsDelta > 0 ? 'REWARD' : 'PENALTY'), reasonCode: template.reasonCode, description, ...gross });
    }
    return o;
  }
}
