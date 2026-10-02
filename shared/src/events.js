// @ts-check
// Realtime messages over the websocket at `/ws` (docs/CLAUDE.md §6.4). A message is JSON `{ t: EVENTS.X, ...payload }`
// like the LAN protocol of the game; a payload never has a key `t`. Always use these names, never strings by hand.
// Rates are in REALTIME (constants.js). Positions are arrays [x, y, z] in world metres rounded to cm.
//
// The match of the arena (arena:state RUNNING) runs over the same connection with the protocol of the game
// (src/net/protocol.js: start, snap, state, cmd, end). It belongs to the game, not to this file.

/**
 * @import {
 *   EmoteId, WorldId, WorldPlayer, Notification, Wallet, Auction, PlayerRestriction, InboxMessage, MatchSettings,
 *   Transaction, SkinId, Locale, ArenaState
 * } from './types.js'
 */

export const EVENTS = Object.freeze({
  // client → server
  HELLO: 'hello',
  WORLD_JOIN: 'world:join',
  WORLD_LEAVE: 'world:leave',
  PLAYER_MOVE: 'player:move',
  EMOTE_SEND: 'emote:send',
  CHALLENGE_START: 'challenge:start',
  ARENA_JOIN: 'arena:join',
  ARENA_READY: 'arena:ready',
  ARENA_LEAVE: 'arena:leave',
  // server → client
  WORLD_ROSTER: 'world:roster',
  WORLD_SNAPSHOT: 'world:snapshot',
  EMOTE_RECEIVED: 'emote:received',
  NOTIFICATION: 'notification',
  WALLET_UPDATED: 'wallet:updated',
  AUCTION_UPDATED: 'auction:updated',
  RESTRICTIONS_UPDATED: 'restrictions:updated',
  INBOX_NEW: 'inbox:new',
  CHALLENGE_STARTED: 'challenge:started',
  MATCH_FOUND: 'match:found',
  MATCH_PRIZE: 'match:prize',
  ARENA_STATE: 'arena:state',
});

// ---- client → server payloads ------------------------------------------------------------------------------------

/**
 * The first message: the token of POST /auth/guest and the language of the page (for what the server says before it
 * knows the player, e.g. that the session expired). (`name` is the LAN display name, as in the LAN `hello`.)
 */
/** @typedef {{ token?: string, locale?: Locale, name?: string }} HelloPayload */
/** @typedef {{ worldId: WorldId }} WorldJoinPayload */
/** @typedef {{}} WorldLeavePayload */
/**
 * p: position, r: [yaw, pitch] in radians, v: velocity (m/s), m: what the rider does (index into RIDER_MODES),
 * s: [x, y, z, yaw] of the scooter while the rider is off it (parked or fallen). At most REALTIME.moveHz.
 */
/**
 * @typedef {{ p: [number, number, number], r: [number, number], v: [number, number, number], m?: number,
 *   s?: [number, number, number, number] }} PlayerMovePayload
 */
/** @typedef {{ emoteId: EmoteId }} EmoteSendPayload */
/** @typedef {{ challengeId: string }} ChallengeStartPayload */
/**
 * The arena of the city the player flies in (signed in, inside the arena): sign up for the line-up as a role of
 * src/config.js (again: another role), say ready (or not), leave the line-up or the running match.
 */
/** @typedef {{ role: string }} ArenaJoinPayload */
/** @typedef {{ ready: boolean }} ArenaReadyPayload */
/** @typedef {{}} ArenaLeavePayload */

// ---- server → client payloads ------------------------------------------------------------------------------------

/** Everybody in the world, sent when it changes. */
/** @typedef {{ players: WorldPlayer[] }} WorldRosterPayload */
/**
 * at: server time (ms); dt: the time of day of the world (0..1, 0 midnight); players: [id, x, y, z, yaw, pitch, mode]
 * each (mode: index into RIDER_MODES), followed by [sx, sy, sz, syaw] of the scooter while its rider is off it, at
 * REALTIME.worldSnapshotHz. Players in a match of the arena are left out (the match shows them).
 */
/**
 * @typedef {{ at: number, dt: number, players: ([string, number, number, number, number, number, number]
 *   | [string, number, number, number, number, number, number, number, number, number, number])[] }} WorldSnapshotPayload
 */
/** @typedef {{ playerId: string, emoteId: EmoteId }} EmoteReceivedPayload */
/** @typedef {{ notification: Notification }} NotificationPayload */
/** @typedef {{ wallet: Wallet }} WalletUpdatedPayload */
/** @typedef {{ auction: Auction }} AuctionUpdatedPayload */
/** @typedef {{ restrictions: PlayerRestriction[] }} RestrictionsUpdatedPayload */
/** @typedef {{ message: InboxMessage }} InboxNewPayload */
/** startedAt: server time (ms) the clock of the challenge started at; token goes into the ChallengeProof. */
/** @typedef {{ challengeId: string, token: string, startedAt: number }} ChallengeStartedPayload */
/** players: the people of the match (bots fill the free places). */
/** @typedef {{ matchId: string, settings: MatchSettings, players: { id: string, nickname: string, skinId: SkinId, team: string }[] }} MatchFoundPayload */
/** The prize of a match of the arena as taxed income (grossAmount, taxAmount, netAmount on the transaction). */
/** @typedef {{ matchId: string, transaction: Transaction }} MatchPrizePayload */
/** The arena of the world: after world:join and whenever it changes. */
/** @typedef {ArenaState} ArenaStatePayload */
