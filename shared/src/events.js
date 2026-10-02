// @ts-check
// Realtime messages over the websocket at `/ws` (docs/CLAUDE.md §6.4). A message is JSON `{ t: EVENTS.X, ...payload }`
// like the LAN protocol of the game; a payload never has a key `t`. Always use these names, never strings by hand.
// Rates are in REALTIME (constants.js). Positions are arrays [x, y, z] in world metres rounded to cm.
//
// The match itself (after match:found for ONLINE, or a LAN room starting) runs over the same connection with the
// protocol of the game (src/net/protocol.js: start, snap, state, cmd, end). It belongs to the game, not to this file.

/**
 * @import {
 *   EmoteId, WorldId, WorldPlayer, Notification, Wallet, Auction, PlayerRestriction, InboxMessage, MatchSettings,
 *   Transaction, SkinId, Locale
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
});

// ---- client → server payloads ------------------------------------------------------------------------------------

/**
 * The first message: the token of POST /auth/guest and the language of the page (for what the server says before it
 * knows the player, e.g. that the session expired). (`name` is the LAN display name, as in the LAN `hello`.)
 */
/** @typedef {{ token?: string, locale?: Locale, name?: string }} HelloPayload */
/** @typedef {{ worldId: WorldId }} WorldJoinPayload */
/** @typedef {{}} WorldLeavePayload */
/** p: position, r: [yaw, pitch] in radians, v: velocity (m/s). At most REALTIME.moveHz. */
/** @typedef {{ p: [number, number, number], r: [number, number], v: [number, number, number] }} PlayerMovePayload */
/** @typedef {{ emoteId: EmoteId }} EmoteSendPayload */
/** @typedef {{ challengeId: string }} ChallengeStartPayload */

// ---- server → client payloads ------------------------------------------------------------------------------------

/** Everybody in the world, sent when it changes. */
/** @typedef {{ players: WorldPlayer[] }} WorldRosterPayload */
/** at: server time (ms); players: [id, x, y, z, yaw, pitch] each, at REALTIME.worldSnapshotHz. */
/** @typedef {{ at: number, players: [string, number, number, number, number, number][] }} WorldSnapshotPayload */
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
/** The prize of a LAN or ONLINE match as taxed income (grossAmount, taxAmount, netAmount on the transaction). */
/** @typedef {{ matchId: string, transaction: Transaction }} MatchPrizePayload */
