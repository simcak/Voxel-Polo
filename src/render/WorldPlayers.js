import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { Rider } from '../entities/Rider.js';
import { SnapshotBuffer } from '../net/interp.js';
import { NET } from '../net/protocol.js';
import { skinOf } from '../rules/restrictions.js';
import { iconSprite } from './iconSprites.js';
import { pixelTexture } from './materials.js';
import { RiderView } from './RiderView.js';

const W = CONFIG.worldPlayers;
const E = CONFIG.emotes;
const P = CONFIG.palette;
const MARKER_PX = 5;             // the far marker is a 5 × 5 pixel diamond
const SELF = 'self';             // the id of your own emotes shown without a server

let markerMaterial = null;
function farMarker() {
  markerMaterial ??= new THREE.SpriteMaterial({
    map: pixelTexture(MARKER_PX, MARKER_PX, (g) => {
      const rows = ['..X..', '.XwX.', 'XwwwX', '.XwX.', '..X..'];
      rows.forEach((row, y) => [...row].forEach((ch, x) => {
        if (ch === '.') return;
        g.fillStyle = ch === 'X' ? P.ink : P.marker;
        g.fillRect(x, y, 1, 1);
      }));
    }),
    sizeAttenuation: false, depthTest: false, transparent: true, fog: false, // seen from afar: the fog must not swallow it
  });
  const sprite = new THREE.Sprite(markerMaterial);
  sprite.scale.set(W.marker.size, W.marker.size, 1);
  sprite.renderOrder = 5;
  return sprite;
}

/**
 * The other players of the shared world (world:roster, world:snapshot), shown NET.interpDelay late like a LAN match.
 * Close by a whole rider on a scooter in their skin, further away only a marker, out of sight nothing. Emotes float
 * over whoever sent one, yourself included.
 */
export class WorldPlayers {
  constructor(scene, ctx, online) {
    this.scene = scene;
    this.ctx = ctx;
    this.online = online;
    this.buffer = new SnapshotBuffer({ delay: NET.interpDelay, keep: W.keep });
    this.players = new Map();     // id → { rider, view, marker, info }
    this.emotes = [];             // { playerId, sprite, left }
    this.clock = 0;
    this.variant = 0;
    this.reach = 1;               // × how far players show whole (the graphics quality)
    online.events.on('world:snapshot', ({ players }) => this.buffer.push(this.clock, players));
    online.events.on('world:emote', ({ playerId, emoteId }) => this.emote(playerId, emoteId));
    online.stores.world.on((world) => this.roster(world.roster));
  }

  get myId() {
    return this.online.profile?.id;
  }

  /** Who is in the world changed: new players get a rider and a marker, those who left are removed. */
  roster(list) {
    const ids = new Set(list.map((p) => p.id));
    for (const [id, p] of this.players) if (!ids.has(id) || p.info.skinId !== list.find((x) => x.id === id).skinId) this.remove(id);
    for (const info of list) if (info.id !== this.myId && !this.players.has(info.id)) this.add(info);
    if (!list.length) this.buffer.clear();
  }

  add(info) {
    const R = CONFIG.roamer;
    const rider = new Rider({ id: this.variant++, team: R.team, role: R.role, index: 0, number: 0, name: info.nickname });
    rider.skin = skinOf(info.skinId);
    const view = new RiderView(rider);
    const marker = farMarker();
    for (const o of view.objects) o.visible = false;
    this.scene.add(...view.objects, marker);
    this.players.set(info.id, { rider, view, marker, info });
  }

  remove(id) {
    const p = this.players.get(id);
    if (!p) return;
    this.scene.remove(...p.view.objects, p.marker);
    this.players.delete(id);
  }

  clear() {
    for (const id of [...this.players.keys()]) this.remove(id);
    for (const e of this.emotes) this.scene.remove(e.sprite);
    this.emotes.length = 0;
    this.buffer.clear();
  }

  emote(playerId, emoteId) {
    const sprite = iconSprite(emoteId, E.size, true);
    this.scene.add(sprite);
    this.emotes = this.emotes.filter((e) => e.playerId !== playerId || (this.scene.remove(e.sprite), false));
    this.emotes.push({ playerId, sprite, left: E.show });
  }

  /** An emote over your own rider (alone, or in a match the server does not pass emotes for). */
  showOwn(emoteId) {
    this.emote(SELF, emoteId);
  }

  /** Where a player is now: our own rider, or the blended snapshot of another one. */
  positionOf(playerId, sampled) {
    if (playerId === this.myId || playerId === SELF) return this.ctx.player?.pos ?? null;
    return sampled.has(playerId) ? this.players.get(playerId)?.rider.pos ?? null : null;
  }

  /** Names over the other players shown whole (ui/NameTags.js): [{ id, name, pos }]. */
  tags() {
    return [...this.players].filter(([, p]) => p.view.objects[0].visible).map(([id, p]) => ({ id, name: p.info.nickname, pos: p.rider.pos }));
  }

  /** The other players where they are shown now (for the maps). */
  positions() {
    return [...this.players.values()].filter((p) => p.marker.visible || p.view.objects[0].visible).map((p) => p.rider.pos);
  }

  update(dt, time, active) {
    this.clock += dt;
    if (!active && this.players.size) {
      for (const id of [...this.players.keys()]) this.remove(id);
      this.buffer.clear();
    }
    const sampled = active ? this.buffer.sample(this.clock) : new Map();
    const cam = this.ctx.camera.position;
    for (const [id, p] of this.players) {
      const s = sampled.get(id);
      const r = p.rider;
      if (s) {
        r.vel.set(s.x - r.pos.x, s.y - r.pos.y, s.z - r.pos.z).divideScalar(Math.max(dt, 1e-3));
        r.pos.set(s.x, s.y, s.z);
        r.yaw = s.yaw;
        r.pitch = s.pitch;
        r.speed = r.vel.length();
        r.mode = s.mode; // walking players walk, their parked scooter stands where they left it
        if (s.scooter) {
          r.scooterPos.set(s.scooter[0], s.scooter[1], s.scooter[2]);
          r.scooterYaw = s.scooter[3];
        }
        r.orient();
      }
      const d = s ? r.pos.distanceTo(cam) : Infinity;
      const near = d < W.nearRadius * this.reach;
      for (const o of p.view.objects) o.visible = near; // the view hides what its rider does not show
      if (near) p.view.update(r, this.ctx, time, dt);
      p.marker.visible = !near && d < W.farRadius;
      if (p.marker.visible) p.marker.position.set(r.pos.x, r.pos.y + W.marker.lift, r.pos.z);
    }
    for (const e of this.emotes) {
      e.left -= dt;
      const pos = this.positionOf(e.playerId, sampled);
      e.sprite.visible = !!pos && e.left > 0 && pos.distanceTo(cam) < E.radius;
      if (pos) e.sprite.position.set(pos.x, pos.y + E.lift + Math.sin(time * E.bob[1]) * E.bob[0], pos.z);
    }
    this.emotes = this.emotes.filter((e) => e.left > 0 || (this.scene.remove(e.sprite), false));
  }
}
