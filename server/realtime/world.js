// @ts-check
// The realtime part of the open world on the hub: sign-in by token, the worlds, moves, emotes, the arena of each city,
// the clock of the worlds and their snapshots, and what other modules announce (auctions to everybody in their city,
// restrictions and skins to the roster).
import { EVENTS } from '../../shared/src/events.js';
import { DEFAULT_LOCALE, LOCALES, REALTIME } from '../../shared/src/constants.js';
import { NET } from '../../src/net/protocol.js';
import { SERVER_CONFIG } from '../config.js';
import { verifyToken } from '../plugins/auth.js';
import { isWorld } from '../lib/worldGeometry.js';
import { localize } from '../lib/text.js';
import { messageLimiter } from './rateLimit.js';
import { WorldHost } from './WorldHost.js';

export function registerWorld(hub, ctx, app) {
  const { players, bus, texts } = ctx;
  /** @type {Map<string, WorldHost>} */
  const worlds = new Map();
  const worldOf = (id) => {
    if (!worlds.has(id)) worlds.set(id, new WorldHost(id, { payPrizes: ctx.payPrizes }));
    return worlds.get(id);
  };
  hub.worlds = worlds;
  hub.allow = messageLimiter(REALTIME, NET.stateRate, SERVER_CONFIG.realtime);

  hub.on(EVENTS.HELLO, (conn, msg) => {
    const playerId = verifyToken(app, msg.token);
    if (!playerId || !players.get(playerId)) {
      // No player to ask: the page says which language it speaks.
      const n = texts.notifications.sessionExpired;
      const locale = LOCALES.includes(msg.locale) ? msg.locale : DEFAULT_LOCALE;
      conn.send({ t: EVENTS.NOTIFICATION, notification: { kind: 'WARNING', title: localize(n.title, locale), body: localize(n.body, locale) } });
      return;
    }
    if (conn.playerId && conn.playerId !== playerId) conn.world?.leave(conn);
    conn.playerId = playerId;
  });

  const signedIn = (fn) => (conn, msg) => conn.playerId && fn(conn, msg);

  hub.on(EVENTS.WORLD_JOIN, signedIn((conn, msg) => {
    if (!isWorld(msg.worldId)) return;
    conn.world?.leave(conn);
    const row = players.get(conn.playerId);
    worldOf(msg.worldId).join(conn, row, players.restrictions(row));
  }));
  hub.on(EVENTS.WORLD_LEAVE, signedIn((conn) => conn.world?.leave(conn)));
  hub.on(EVENTS.PLAYER_MOVE, signedIn((conn, msg) => {
    const p = conn.world?.move(conn, msg, Date.now());
    if (p) bus.emit('world:moved', { playerId: conn.playerId, worldId: conn.world.worldId, p });
  }));
  hub.on(EVENTS.EMOTE_SEND, signedIn((conn, msg) => conn.world?.emote(conn, msg.emoteId)));
  hub.on(EVENTS.CHALLENGE_START, signedIn((conn, msg) => {
    const started = ctx.services.challenges.start(conn.playerId, msg.challengeId);
    if (started) conn.send({ t: EVENTS.CHALLENGE_STARTED, ...started });
  }));
  // The arena of the city the player flies in.
  const inArena = (fn) => signedIn((conn, msg) => conn.world && fn(conn.world.arena, conn, msg));
  hub.on(EVENTS.ARENA_JOIN, inArena((arena, conn, msg) => arena.join(conn, msg.role)));
  hub.on(EVENTS.ARENA_READY, inArena((arena, conn, msg) => arena.ready(conn, msg.ready)));
  hub.on(EVENTS.ARENA_LEAVE, inArena((arena, conn) => arena.leave(conn)));
  hub.onClose((conn) => conn.world?.leave(conn));

  // The clock of every world (time of day, the arena and its match), and the snapshots.
  let since = 0;
  hub.onTick((elapsed) => {
    for (const w of worlds.values()) w.tick(elapsed);
    since += elapsed;
    if (since < 1 / REALTIME.worldSnapshotHz) return;
    since = 0;
    const now = Date.now();
    for (const w of worlds.values()) w.flush(now);
  });

  const refresh = ({ playerId }) => {
    const row = players.get(playerId);
    for (const w of worlds.values()) w.update(row, players.restrictions(row));
  };
  bus.on('restrictions:changed', refresh);
  bus.on('skin:changed', refresh);
  bus.on('auction:updated', (auction) => worlds.get(auction.worldId)?.broadcast(EVENTS.AUCTION_UPDATED, { auction }));

  /** Where a player is right now (null when not flying in that world). */
  hub.positionOf = (playerId, worldId) => worlds.get(worldId)?.members.get(playerId)?.p ?? null;
  return worlds;
}
