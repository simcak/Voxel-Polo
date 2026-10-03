// The arena of a city in the mocks: the line-up and its countdown like the server's (server/realtime/ArenaHost.js),
// with a few made-up people signing up after you. The mocks have no referee: when the match starts the page plays it
// in its seat against bots (core/game/arena.js) and reports the result; reportMatch pays the prize like the server.
import { ARENA_PHASES } from '../../../../shared/src/constants.js';
import { EVENTS } from '../../../../shared/src/events.js';
import { CONFIG } from '../../../config.js';
import { pickSeat } from '../../protocol.js';
import { arenaMatch } from '../../../world/Pitch.js';
import { nameOf, nameSeed } from './profile.js';

const M = CONFIG.mock;
const A = M.arena;
const [IDLE, GATHERING, RUNNING] = ARENA_PHASES;
const MS = 1000;

export function install(server) {
  const arenas = server.state.arenas;
  const arenaOf = (worldId) => (arenas[worldId] ??= { phase: IDLE, seats: [], startsAt: 0, matchId: null });
  const worldOf = (peer) => server.world.peers.get(peer)?.worldId ?? null;
  const peersIn = (worldId) => [...server.world.peers].filter(([, w]) => w.worldId === worldId).map(([peer]) => peer);
  const roles = Object.keys(CONFIG.roles);

  /** The ArenaState of the contract (names of the made-up people in the language of the moment). */
  function state(worldId) {
    const a = arenaOf(worldId);
    const seats = a.seats.map(({ name, joinAt, readyAt, ...seat }) => ({ ...seat, nickname: name ? nameOf(server, name) : server.publicName }));
    const out = { worldId, phase: a.phase, seats };
    if (a.phase === GATHERING) out.startsIn = Math.max(0, (a.startsAt - server.now()) / MS);
    if (a.phase === RUNNING) Object.assign(out, { matchId: a.matchId, score: arenaMatch(worldId).teams.map(() => 0) });
    return out;
  }

  const broadcast = (worldId) => server.emit(EVENTS.ARENA_STATE, state(worldId), peersIn(worldId));
  /** world:join sends the arena of the city (routes/world.js). */
  server.arenaState = (peer, worldId) => server.emit(EVENTS.ARENA_STATE, state(worldId), [peer]);

  const seatIn = (a, entry) => {
    const at = pickSeat(a.seats, arenaMatch(entry.worldId).teams, entry.role);
    if (at) a.seats.push({ playerId: entry.playerId, skinId: entry.skinId, ready: false, ...at, name: entry.name, joinAt: entry.joinAt, readyAt: entry.readyAt });
    return !!at;
  };

  server.on(EVENTS.ARENA_JOIN, (peer, { role }) => {
    const worldId = worldOf(peer);
    if (!worldId || !CONFIG.roles[role]) return;
    const a = arenaOf(worldId);
    const me = server.state.player.id;
    const had = a.seats.find((s) => s.playerId === me);
    if (a.phase === RUNNING || had?.role === role) return;
    a.seats = a.seats.filter((s) => s.playerId !== me);
    if (!seatIn(a, { worldId, playerId: me, role, skinId: server.state.player.skinId })) return;
    if (had) a.seats.find((s) => s.playerId === me).ready = had.ready;
    if (a.phase === IDLE) {
      a.phase = GATHERING;
      a.startsAt = server.now() + A.startDelay * MS;
      // Made-up people sign up a little later and get ready.
      for (let i = 0; i < A.people; i++) {
        const joinAt = server.now() + server.between(A.joinAfter) * MS;
        a.waiting = [...(a.waiting ?? []), { playerId: `mock-${server.id('p')}`, name: nameSeed(server), role: server.pick(roles), skinId: server.pick(M.bots.skins), joinAt, readyAt: joinAt + server.between(A.readyAfter) * MS }];
      }
    }
    broadcast(worldId);
  });

  server.on(EVENTS.ARENA_READY, (peer, { ready }) => {
    const worldId = worldOf(peer);
    const a = worldId && arenaOf(worldId);
    const seat = a?.seats.find((s) => s.playerId === server.state.player.id);
    if (!seat) return;
    seat.ready = !!ready;
    broadcast(worldId);
  });

  server.on(EVENTS.ARENA_LEAVE, (peer) => {
    const worldId = worldOf(peer);
    if (!worldId) return;
    const a = arenaOf(worldId);
    a.seats = a.seats.filter((s) => s.playerId !== server.state.player.id);
    // Without you the made-up people go home too.
    if (!a.seats.some((s) => !s.name)) Object.assign(a, { phase: IDLE, seats: [], waiting: [], matchId: null });
    broadcast(worldId);
  });

  server.onTick((now) => {
    for (const [worldId, a] of Object.entries(arenas)) {
      if (a.phase !== GATHERING) continue;
      let changed = false;
      for (const w of (a.waiting ?? []).filter((x) => now >= x.joinAt)) changed = seatIn(a, { worldId, ...w }) || changed;
      a.waiting = (a.waiting ?? []).filter((x) => now < x.joinAt);
      for (const s of a.seats) if (s.name && !s.ready && now >= s.readyAt) changed = s.ready = true;
      if (a.seats.every((s) => s.ready)) a.startsAt = Math.min(a.startsAt, now + A.readyDelay * MS);
      if (now >= a.startsAt) Object.assign(a, { phase: RUNNING, matchId: server.id('match'), waiting: [] });
      if (changed || a.phase === RUNNING) broadcast(worldId);
    }
  });

  /** The page's stand-in match ended: the prize is taxed income, like the server would pay; the arena is idle again. */
  server.reportMatch = (matchId, { won, goals }) => {
    const entry = Object.entries(arenas).find(([, a]) => a.matchId === matchId);
    if (!entry) return;
    const [worldId, a] = entry;
    Object.assign(a, { phase: IDLE, seats: [], matchId: null });
    const P = M.prize;
    const amounts = server.taxed(P.played + (won ? P.win : 0) + goals * P.goal);
    const tx = server.book({ amount: amounts.netAmount, type: 'INCOME', reasonCode: 'MATCH_PRIZE', description: server.both('txPrize'), ...amounts });
    server.emit(EVENTS.MATCH_PRIZE, { matchId, transaction: server.txOut(tx) });
    server.notify('MATCH', 'notePrizeTitle', 'notePrizeBody', { gross: amounts.grossAmount, tax: amounts.taxAmount, net: amounts.netAmount }, matchId);
    broadcast(worldId);
    server.save();
  };
}
