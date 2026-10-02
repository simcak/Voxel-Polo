// @ts-check
// One shared open world (a city, worldId = arena id). The browser flies its own rider as it always did; the server
// only keeps where everybody is, checks it is possible (speed against src/config.js and SLOWED, the map ellipse, the
// ceiling, the terrain) and tells everybody: world:roster when it changes, world:snapshot at REALTIME.worldSnapshotHz.
// Players reach each other only through emotes of the whitelist. Others see only the generated nickname.
import { EMOTES } from '../../shared/src/constants.js';
import { EVENTS } from '../../shared/src/events.js';
import { r2 } from '../../src/net/protocol.js';
import { SERVER_CONFIG } from '../config.js';
import { maxRoamSpeed } from '../../src/rules/restrictions.js';
import { inBounds, regionOf } from '../lib/worldGeometry.js';

/** @typedef {import('../../shared/src/types.js').WorldPlayer} WorldPlayer */
/** @typedef {import('../../shared/src/types.js').SkinId} SkinId */

const MV = SERVER_CONFIG.realtime.move;
/** The look without a skin item (SKIN_IDS). */
export const DEFAULT_SKIN = 'DEFAULT';
const MS = 1000;

const isVec = (v, n) => Array.isArray(v) && v.length === n && v.every(Number.isFinite);

/** The skin others see: none while NO_SKINS. @returns {SkinId} */
export const visibleSkin = (row, restrictions) => (restrictions.includes('NO_SKINS') ? DEFAULT_SKIN : row.skin_id);

export class WorldHost {
  constructor(worldId) {
    this.worldId = worldId;
    this.region = regionOf(worldId);
    /** @type {Map<string, { conn: any, nickname: string, skinId: SkinId, restrictions: string[], p: number[], r: number[], at: number, placed: boolean }>} */
    this.members = new Map();
    this.rosterDirty = false;
  }

  /** @param {any} conn @param {any} row a players row @param {string[]} restrictions */
  join(conn, row, restrictions) {
    this.members.set(row.id, {
      conn, nickname: row.public_nickname, skinId: visibleSkin(row, restrictions), restrictions,
      p: [this.region.spawnAt.x, this.region.spawnAt.y, this.region.spawnAt.z], r: [this.region.spawnYaw, 0], at: 0, placed: false,
    });
    conn.world = this;
    this.rosterDirty = true;
  }

  leave(conn) {
    const m = this.members.get(conn.playerId);
    if (m?.conn === conn) {
      this.members.delete(conn.playerId);
      this.rosterDirty = true;
    }
    conn.world = null;
  }

  /** The player's skin or restrictions changed. */
  update(row, restrictions) {
    const m = this.members.get(row.id);
    if (!m) return;
    m.restrictions = restrictions;
    m.skinId = visibleSkin(row, restrictions);
    this.rosterDirty = true;
  }

  /**
   * player:move { p, r, v }: stored when it is possible, dropped otherwise.
   * @returns {number[] | null} the accepted position
   */
  move(conn, msg, now) {
    const m = this.members.get(conn.playerId);
    if (!m || m.conn !== conn || !isVec(msg.p, 3) || !isVec(msg.r, 2) || !isVec(msg.v, 3)) return null;
    const [x, y, z] = msg.p;
    const R = this.region;
    if (!inBounds(R, { x, z }, MV.boundsTolerance) || y > R.ceiling + MV.ceilingTolerance || y < R.heightAt(x, z) - MV.groundTolerance) return null;
    if (m.placed) {
      const dt = (now - m.at) / MS;
      const reach = maxRoamSpeed(this.worldId, m.restrictions) * (1 + MV.speedTolerance) * dt + MV.slackMeters;
      if (Math.hypot(x - m.p[0], y - m.p[1], z - m.p[2]) > reach) return null;
    }
    m.p = [x, y, z];
    m.r = [msg.r[0], msg.r[1]];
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

  snapshot(now) {
    return { at: now, players: [...this.members].map(([id, m]) => [id, r2(m.p[0]), r2(m.p[1]), r2(m.p[2]), r2(m.r[0]), r2(m.r[1])]) };
  }

  broadcast(t, payload) {
    for (const m of this.members.values()) m.conn.send({ t, ...payload });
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
