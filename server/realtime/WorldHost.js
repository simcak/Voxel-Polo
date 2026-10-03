// @ts-check
// One shared open world (a city, worldId = arena id). The browser flies its own rider as it always did; the server
// only keeps where everybody is, checks it is possible (speed against src/config.js and SLOWED, the map ellipse, the
// ceiling, the terrain) and tells everybody: world:roster when it changes, world:snapshot at REALTIME.worldSnapshotHz
// with the time of day of the world. Players reach each other only through emotes of the whitelist. Others see only
// the generated nickname. The arena of the city (ArenaHost) plays its matches with members of the world: while in
// one they stay members, but busy (out of the snapshots, their moves ignored).
import { EMOTES, RIDER_MODES } from '../../shared/src/constants.js';
import { EVENTS } from '../../shared/src/events.js';
import { CONFIG } from '../../src/config.js';
import { DayClock } from '../../src/core/DayClock.js';
import { r2 } from '../../src/net/protocol.js';
import { SERVER_CONFIG } from '../config.js';
import { maxRoamSpeed } from '../../src/rules/restrictions.js';
import { inBounds, regionOf } from '../lib/worldGeometry.js';
import { ArenaHost } from './ArenaHost.js';
import { dayStamp } from './matchLoop.js';

/** @typedef {import('../../shared/src/types.js').WorldPlayer} WorldPlayer */
/** @typedef {import('../../shared/src/types.js').SkinId} SkinId */
/**
 * @typedef {{ conn: any, nickname: string, skinId: SkinId, restrictions: string[], p: number[], r: number[], at: number,
 *   placed: boolean, mode: number, scooter: number[] | null, busy: boolean }} Member
 */

const MV = SERVER_CONFIG.realtime.move;
const G = CONFIG.ground;
/** The look without a skin item (SKIN_IDS). */
export const DEFAULT_SKIN = 'DEFAULT';
const MS = 1000;
const FLYING = RIDER_MODES.indexOf('fly');
const WALKING = RIDER_MODES.indexOf('walk');

const isVec = (v, n) => Array.isArray(v) && v.length === n && v.every(Number.isFinite);

/** The skin others see: none while NO_SKINS. @returns {SkinId} */
export const visibleSkin = (row, restrictions) => (restrictions.includes('NO_SKINS') ? DEFAULT_SKIN : row.skin_id);

export class WorldHost {
  /** @param {string} worldId @param {ConstructorParameters<typeof ArenaHost>[1]} [hooks] */
  constructor(worldId, hooks = {}) {
    this.worldId = worldId;
    this.region = regionOf(worldId);
    /** @type {Map<string, Member>} */
    this.members = new Map();
    this.rosterDirty = false;
    this.day = new DayClock(SERVER_CONFIG.world.daytime);
    this.arena = new ArenaHost(this, hooks);
  }

  /** @param {any} conn @param {any} row a players row @param {string[]} restrictions */
  join(conn, row, restrictions) {
    this.members.set(row.id, {
      conn, nickname: row.public_nickname, skinId: visibleSkin(row, restrictions), restrictions,
      p: [this.region.spawnAt.x, this.region.spawnAt.y, this.region.spawnAt.z], r: [this.region.spawnYaw, 0], at: 0, placed: false,
      mode: FLYING, scooter: null, busy: false,
    });
    conn.world = this;
    this.rosterDirty = true;
    conn.send({ t: EVENTS.ARENA_STATE, ...this.arena.state() });
  }

  leave(conn) {
    this.arena.leave(conn);
    const m = this.members.get(conn.playerId);
    if (m?.conn === conn) {
      this.members.delete(conn.playerId);
      this.rosterDirty = true;
    }
    conn.world = null;
  }

  /** This connection is the one its player flies the world with. */
  has(conn) {
    return this.members.get(conn.playerId)?.conn === conn;
  }

  /** Inside the arena of the city, as the server last knew it. */
  inArena(playerId) {
    const m = this.members.get(playerId);
    return !!m && this.region.inArena({ x: m.p[0], y: m.p[1], z: m.p[2] });
  }

  /** The player's skin or restrictions changed. */
  update(row, restrictions) {
    const m = this.members.get(row.id);
    if (!m) return;
    m.restrictions = restrictions;
    m.skinId = visibleSkin(row, restrictions);
    this.rosterDirty = true;
  }

  /** In a match of the arena: out of the snapshots, moves ignored. */
  setBusy(playerId, busy) {
    const m = this.members.get(playerId);
    if (m) m.busy = busy;
  }

  /** Puts a player where their rider of a match ended up: the next move is checked from there. */
  place(playerId, pos, yaw, pitch) {
    const m = this.members.get(playerId);
    if (!m) return;
    m.p = [pos.x, pos.y, pos.z];
    m.r = [yaw, pitch];
    m.at = Date.now();
    m.placed = true;
    m.mode = FLYING;
    m.scooter = null;
  }

  /** On the ground of the city or in the air over it, inside the map and under the ceiling. */
  possible(x, y, z) {
    const R = this.region;
    return inBounds(R, { x, z }, MV.boundsTolerance) && y <= R.ceiling + MV.ceilingTolerance && y >= R.heightAt(x, z) - MV.groundTolerance;
  }

  /**
   * player:move { p, r, v, m?, s? }: stored when it is possible, dropped otherwise (and always while busy). A walker
   * stands on the ground and moves at running speed at most; a scooter they are off stands on the ground of the map.
   * @returns {number[] | null} the accepted position
   */
  move(conn, msg, now) {
    const m = this.members.get(conn.playerId);
    if (!m || m.conn !== conn || m.busy || !isVec(msg.p, 3) || !isVec(msg.r, 2) || !isVec(msg.v, 3)) return null;
    const [x, y, z] = msg.p;
    const mode = msg.m === undefined ? FLYING : msg.m;
    if (!Number.isInteger(mode) || !RIDER_MODES[mode] || !this.possible(x, y, z)) return null;
    const walking = mode === WALKING;
    if (walking && Math.abs(y - G.standHeight - this.region.heightAt(x, z)) > MV.footTolerance) return null;
    if (m.placed) {
      const dt = (now - m.at) / MS;
      const top = walking && m.mode === WALKING ? G.walkSpeed * G.runFactor : maxRoamSpeed(this.worldId, m.restrictions);
      if (Math.hypot(x - m.p[0], y - m.p[1], z - m.p[2]) > top * (1 + MV.speedTolerance) * dt + MV.slackMeters) return null;
    }
    m.p = [x, y, z];
    m.r = [msg.r[0], msg.r[1]];
    m.mode = mode;
    const s = msg.s;
    m.scooter = mode !== FLYING && isVec(s, 4) && this.possible(s[0], s[1], s[2]) ? s : null;
    m.at = now;
    m.placed = true;
    return m.p;
  }

  /** emote:send: only an id of the whitelist goes out (the cooldown is the hub's rate limit). */
  emote(conn, emoteId) {
    if (!this.members.has(conn.playerId) || !EMOTES.includes(emoteId)) return false;
    this.broadcast(EVENTS.EMOTE_RECEIVED, { playerId: conn.playerId, emoteId });
    return true;
  }

  /** @returns {{ players: WorldPlayer[] }} */
  roster() {
    return { players: [...this.members].map(([id, m]) => ({ id, nickname: m.nickname, skinId: m.skinId })) };
  }

  /** Everybody not in a match: [id, x, y, z, yaw, pitch, mode] (+ [sx, sy, sz, syaw] of a scooter they are off). */
  snapshot(now) {
    const players = [...this.members].filter(([, m]) => !m.busy).map(([id, m]) => [
      id, r2(m.p[0]), r2(m.p[1]), r2(m.p[2]), r2(m.r[0]), r2(m.r[1]), m.mode, ...(m.scooter ? m.scooter.map(r2) : []),
    ]);
    return { at: now, dt: dayStamp(this.day.time), players };
  }

  broadcast(t, payload) {
    for (const m of this.members.values()) m.conn.send({ t, ...payload });
  }

  /** The clock of the world: its time of day and its arena. */
  tick(elapsed) {
    this.day.advance(elapsed);
    this.arena.tick(elapsed, this.day.time);
  }

  /** The snapshot clock: the roster when it changed, then the snapshot. */
  flush(now) {
    if (!this.members.size) return;
    if (this.rosterDirty) {
      this.rosterDirty = false;
      this.broadcast(EVENTS.WORLD_ROSTER, this.roster());
    }
    this.broadcast(EVENTS.WORLD_SNAPSHOT, this.snapshot(now));
  }
}
