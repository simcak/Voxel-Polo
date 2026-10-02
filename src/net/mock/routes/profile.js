// Guest login, the profile, the wallet and its ledger, quests, the inventory and skins.
import { LOCALES, NICKNAME } from '../../../../shared/src/constants.js';
import { detectRealData } from '../../../../shared/src/realData.js';
import { CONFIG, TEXTS } from '../../../config.js';
import { MockError } from '../server.js';
import { FIXTURES as F, itemById } from '../fixtures.js';

/**
 * A generated pair of words, the only name other players see online (docs/CLAUDE.md §3.3), kept as indexes into
 * mock.nicknames so that it reads in the language of the moment (see nameOf).
 */
export function nameSeed(server) {
  const N = TEXTS[server.locale].mock.nicknames;
  return [Math.floor(server.random() * N.first.length), Math.floor(server.random() * N.second.length)];
}

/** The generated name of a seed in the current language. */
export function nameOf(server, [first, second]) {
  const N = TEXTS[server.locale].mock.nicknames;
  return `${N.first[first % N.first.length]} ${N.second[second % N.second.length]}`;
}

export function questOut(server, q) {
  const out = { id: q.id, kind: q.kind, title: server.loc(q.title), summary: server.loc(q.summary), status: server.state.quests[q.id] ?? q.status };
  for (const k of ['npcId', 'worldId', 'position']) if (q[k] !== undefined) out[k] = q[k];
  return out;
}

export function itemRef(server, itemId) {
  const item = itemById(itemId);
  const ref = { itemId, kind: item.kind, name: server.loc(item.name) };
  if (item.skinId) ref.skinId = item.skinId;
  return ref;
}

export function install(server) {
  server.route('guest', ({ body }) => {
    const nickname = String(body.nickname ?? '').trim();
    if (nickname.length < NICKNAME.minLength || nickname.length > NICKNAME.maxLength) throw new MockError('VALIDATION', 'nickname');
    if (detectRealData(nickname).blocked) throw new MockError('REAL_DATA_BLOCKED', 'nickname');
    const st = server.state;
    st.player.nickname = nickname;
    st.player.locale = LOCALES.includes(body.locale) ? body.locale : st.player.locale;
    st.player.publicSeed ??= nameSeed(server);
    st.token = `mock-${server.id('token')}-${Math.floor(server.random() * 1e9).toString(36)}`;
    return { token: st.token, player: server.playerOut() };
  });

  server.route('me', () => server.playerOut());

  server.route('patchMe', ({ body }) => {
    if (body.locale !== undefined) {
      if (!LOCALES.includes(body.locale)) throw new MockError('VALIDATION', 'locale');
      server.state.player.locale = body.locale;
    }
    return server.playerOut();
  });

  server.route('wallet', () => server.walletOut());
  server.route('transactions', () => server.state.ledger.slice(0, CONFIG.mock.ledgerLength).map((tx) => server.txOut(tx)));

  server.route('quests', () => F.quests.map((q) => questOut(server, q)));
  server.route('acceptQuest', ({ params }) => {
    const q = F.quests.find((x) => x.id === params.id);
    if (!q) throw new MockError('NOT_FOUND', params.id);
    if (server.state.quests[q.id] === 'AVAILABLE') server.state.quests[q.id] = 'ACTIVE';
    return questOut(server, q);
  });

  server.route('inventory', () => Object.entries(server.state.inventory)
    .filter(([, qty]) => qty > 0)
    .map(([itemId, qty]) => ({ item: itemRef(server, itemId), qty })));

  // itemId null puts the default look back.
  server.route('equip', ({ body }) => {
    if (body.itemId === null) {
      server.state.player.skinId = 'DEFAULT';
      return server.playerOut();
    }
    const item = itemById(body.itemId);
    if (!item) throw new MockError('NOT_FOUND', body.itemId);
    if (item.kind !== 'SKIN') throw new MockError('VALIDATION', 'not a skin');
    if (!(server.state.inventory[item.itemId] > 0)) throw new MockError('CONFLICT', 'not owned');
    server.state.player.skinId = item.skinId;
    return server.playerOut();
  });
}
