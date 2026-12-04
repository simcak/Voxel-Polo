import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { easeInOut, pick, randIn } from '../core/math.js';
import { toon } from '../render/materials.js';
import { drawFitted, fitText } from '../render/pixelFont.js';

const CR = CONFIG.crowd;
const P = CONFIG.palette;
const ATLAS_WIDTH = 1024;
const PAD = 4;                   // pixels of background around every atlas region, so regions never bleed into each other
const CARD_FORWARD = 0.35;       // metres a card is held in front of the fan
const CARD_DROP = 0.6;           // metres a card rises while it is lifted
const LIGHT_BACKGROUND = 0.35;   // relative luminance above which a card gets dark letters
const dummy = new THREE.Object3D();
const forward = new THREE.Vector3();
const color = new THREE.Color();

const fill = (text, team) => text.replaceAll('{team}', CONFIG.teams[team].name);

/** Dark or light letters, whichever reads better on `background`. */
function letterColor(background) {
  color.set(background).convertSRGBToLinear();
  const luminance = 0.2126 * color.r + 0.7152 * color.g + 0.0722 * color.b;
  return luminance > LIGHT_BACKGROUND ? P.ink : P.paper;
}

/** A plain material that shows one atlas tile per instance (attribute aTile = u, v, width, height in UV). */
function tiledMaterial(map) {
  const material = new THREE.MeshBasicMaterial({ map });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aTile;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\n\tvMapUv = aTile.xy + uv * aTile.zw;');
  };
  return material;
}

/**
 * Fans on the stands of an arena. `sections` come from the arena's scenery:
 * [{ team, rows: [[{ pos, yaw, width? }]], card: [width, height] }] with rows from the front (lowest) to the
 * back and seats from left to right as seen from the pitch; `card` is the size of one mosaic card, `width`
 * (optional) stretches the card of one seat (curved rows).
 * Every now and then a whole section raises cards that together show a slogan (a mosaic), or a few fans
 * raise small signs. After a goal the scoring team's fans jump and show the goal mosaic.
 */
export class Crowd {
  constructor(world, sections = []) {
    this.sections = sections;
    this.teams = world.pitch.teams;
    this.fans = [];
    this.active = new Set();      // fans whose card or jump is moving (only their matrices are rewritten)
    this.cheer = { team: null, time: 0 };
    this.timer = randIn(CR.every);
    this.time = 0;
    for (const section of sections) {
      section.fans = [];
      section.rows.forEach((row, r) => row.forEach((seat, c) => {
        const fan = { index: this.fans.length, section, row: r, col: c, team: section.team, seat, phase: world.r(0, Math.PI * 2),
          k: 0, dir: 0, hold: 0, size: section.card, jumping: false };
        section.fans.push(fan);
        this.fans.push(fan);
      }));
    }
    this.byTeam = Object.fromEntries(this.teams.map((t) => [t, this.fans.filter((f) => f.team === t)]));
    if (!this.fans.length) return;
    // Instances in a shuffled order (the same on every load): drawing only the first of them (setShare) thins every
    // stand evenly instead of emptying the last ones.
    const order = this.fans.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(world.r(0, i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    this.fans.forEach((fan, i) => (fan.index = order[i]));
    this.buildAtlas();
    this.buildMeshes(world);
  }

  /** Draws this share of the fans (the graphics quality). */
  setShare(share) {
    if (!this.fans.length) return;
    const count = Math.round(this.fans.length * share);
    for (const mesh of [this.bodies, this.heads, this.cards]) mesh.count = count;
  }

  // ── Atlas: every mosaic and sign of both teams, drawn once ───────────────
  buildAtlas() {
    const regions = [];
    const th = CR.tile;
    for (const team of this.teams) {
      const T = CONFIG.teams[team];
      const shapes = new Map();
      for (const s of this.sections.filter((x) => x.team === team)) {
        const cols = Math.max(...s.rows.map((row) => row.length));
        const tw = Math.max(1, Math.round((th * s.card[0]) / s.card[1]));
        s.shape = `${team}|${cols}x${s.rows.length}x${tw}`;
        shapes.set(s.shape, { cols, rows: s.rows.length, tw });
      }
      const messages = [...CR.mosaics, CR.goalMosaic, CR.penaltyMosaics.shooter, CR.penaltyMosaics.keeper];
      for (const [shape, { cols, rows, tw }] of shapes) {
        for (const message of new Set(messages)) {
          regions.push({ key: `${shape}|${message}`, w: cols * tw, h: rows * th, tw, th, text: fill(message, team), background: T.color });
        }
      }
      const [sw, sh] = CR.card.single;
      const signH = CR.signPixels;
      for (const sign of new Set(CR.signs)) {
        regions.push({ key: `${team}|sign|${sign}`, w: Math.round((signH * sw) / sh), h: signH, text: fill(sign, team), background: T.light, ink: T.shade });
      }
    }
    // Shelf packing: tallest first, rows of regions across the atlas.
    regions.sort((a, b) => b.h - a.h);
    let x = 0;
    let y = 0;
    let shelf = 0;
    for (const r of regions) {
      if (x + r.w + 2 * PAD > ATLAS_WIDTH) {
        x = 0;
        y += shelf;
        shelf = 0;
      }
      r.x = x + PAD;
      r.y = y + PAD;
      x += r.w + 2 * PAD;
      shelf = Math.max(shelf, r.h + 2 * PAD);
    }
    const canvas = document.createElement('canvas');
    canvas.width = ATLAS_WIDTH;
    canvas.height = y + shelf;
    const g = canvas.getContext('2d');
    for (const r of regions) {
      g.fillStyle = r.background;
      g.fillRect(r.x - PAD, r.y - PAD, r.w + 2 * PAD, r.h + 2 * PAD);
      drawFitted(g, fitText(r.text, r.w - 2, r.h - 2), r.x + 1, r.y + 1, r.w - 2, r.h - 2, r.ink ?? letterColor(r.background));
    }
    this.texture = new THREE.CanvasTexture(canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.magFilter = THREE.NearestFilter;
    this.regions = new Map(regions.map((r) => [r.key, r]));
    this.atlasSize = [canvas.width, canvas.height];
  }

  /** Another language: the mosaics and signs painted again (cards held up now keep their place on the atlas). */
  retext() {
    if (!this.fans.length) return;
    const old = this.texture;
    this.buildAtlas();
    this.cards.material.map = this.texture;
    old.dispose();
  }

  /** UV rectangle (u, v, width, height) of a pixel rectangle of the atlas (the canvas is flipped on upload). */
  uv(x, y, w, h) {
    const [W, H] = this.atlasSize;
    return [x / W, 1 - (y + h) / H, w / W, h / H];
  }

  // ── Meshes ───────────────────────────────────────────────────────────────
  buildMeshes(world) {
    const n = this.fans.length;
    const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    const base = toon('#ffffff');
    this.bodies = new THREE.InstancedMesh(box, base, n);
    this.heads = new THREE.InstancedMesh(box, base, n);
    const plane = new THREE.PlaneGeometry(1, 1);
    this.tiles = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4);
    plane.setAttribute('aTile', this.tiles);
    this.cards = new THREE.InstancedMesh(plane, tiledMaterial(this.texture), n);
    const choose = (list) => list[Math.floor(world.r(0, list.length))]; // the same crowd on every load
    for (const fan of this.fans) {
      const T = CONFIG.teams[fan.team];
      this.bodies.setColorAt(fan.index, color.set(choose([T.color, T.color, T.light, T.shade, P.stand])));
      this.heads.setColorAt(fan.index, color.set(choose(P.skin)));
      this.place(fan);
    }
    for (const mesh of [this.bodies, this.heads, this.cards]) {
      mesh.frustumCulled = false; // the instances spread far from the mesh origin
      world.add(mesh);
    }
  }

  /** Writes the matrices of one fan: body, head and card (hidden while down). */
  place(fan) {
    const F = CR.fan;
    const { pos, yaw } = fan.seat;
    const jump = fan.jumping ? Math.abs(Math.sin(this.time * CR.cheer.speed + fan.phase)) * CR.cheer.jump : 0;
    dummy.rotation.set(0, yaw, 0);
    dummy.position.set(pos.x, pos.y + jump, pos.z);
    dummy.scale.set(F.width, F.height, F.width * 0.8);
    dummy.updateMatrix();
    this.bodies.setMatrixAt(fan.index, dummy.matrix);
    dummy.position.y += F.height;
    dummy.scale.setScalar(F.head);
    dummy.updateMatrix();
    this.heads.setMatrixAt(fan.index, dummy.matrix);
    const e = easeInOut(fan.k);
    if (e > 0) {
      forward.set(Math.sin(yaw), 0, Math.cos(yaw));
      const lift = fan.single ? CR.card.singleLift : CR.card.lift;
      dummy.position.set(pos.x, pos.y + jump + lift - CARD_DROP * (1 - e), pos.z).addScaledVector(forward, CARD_FORWARD);
      const [w, h] = fan.size;
      dummy.scale.set(w * (fan.single ? 1 : fan.seat.width ?? 1) * e, h * e, 1);
    } else {
      dummy.scale.setScalar(0);
    }
    dummy.updateMatrix();
    this.cards.setMatrixAt(fan.index, dummy.matrix);
  }

  // ── Cards ────────────────────────────────────────────────────────────────
  raise(fan, tile, size, hold, single = false) {
    Object.assign(fan, { size, hold, single, dir: 1 });
    this.tiles.setXYZW(fan.index, ...tile);
    this.tiles.needsUpdate = true;
    this.active.add(fan);
  }

  /** A whole section shows `message` together: every card is one tile of the picture. */
  mosaic(section, message, hold = randIn(CR.hold)) {
    const r = this.regions.get(`${section.shape}|${message}`);
    if (!r) return;
    const rows = section.rows.length;
    for (const fan of section.fans) {
      const tile = this.uv(r.x + fan.col * r.tw, r.y + (rows - 1 - fan.row) * r.th, r.tw, r.th);
      this.raise(fan, tile, section.card, hold);
    }
  }

  /** A few fans of one team hold up small signs. */
  singles(team) {
    const fans = this.byTeam[team];
    const count = Math.round(fans.length * CR.singleShare);
    for (let i = 0; i < count; i++) {
      const r = this.regions.get(`${team}|sign|${pick(CR.signs)}`);
      this.raise(pick(fans), this.uv(r.x, r.y, r.w, r.h), CR.card.single, randIn(CR.hold), true);
    }
  }

  wave() {
    const team = pick(this.teams);
    const sections = this.sections.filter((s) => s.team === team);
    if (!sections.length) return;
    if (Math.random() < CR.mosaicChance) this.mosaic(pick(sections), pick(CR.mosaics));
    else this.singles(team);
  }

  /** The scoring team's fans jump for `seconds` and every one of their sections shows the goal mosaic. */
  celebrate(team, seconds) {
    if (!this.fans.length) return;
    this.cheer = { team, time: seconds };
    for (const fan of this.byTeam[team] ?? []) {
      fan.jumping = true;
      this.active.add(fan);
    }
    for (const s of this.sections) if (s.team === team) this.mosaic(s, CR.goalMosaic, seconds);
  }

  /** A penalty shot: both ends of the stands answer with their own mosaic. */
  penalty(shooterTeam) {
    if (!this.fans.length) return;
    for (const s of this.sections) this.mosaic(s, s.team === shooterTeam ? CR.penaltyMosaics.shooter : CR.penaltyMosaics.keeper);
  }

  update(dt) {
    if (!this.fans.length) return;
    this.time += dt;
    this.timer -= dt;
    if (this.timer <= 0) {
      this.timer = randIn(CR.every);
      this.wave();
    }
    if (this.cheer.time > 0) {
      this.cheer.time -= dt;
      if (this.cheer.time <= 0) for (const fan of this.fans) fan.jumping = false; // one more write puts them down
    }
    if (!this.active.size) return;
    for (const fan of this.active) {
      if (fan.dir > 0) {
        fan.k = Math.min(1, fan.k + dt / CR.raise);
        if (fan.k >= 1 && (fan.hold -= dt) <= 0) fan.dir = -1;
      } else if (fan.dir < 0) {
        fan.k = Math.max(0, fan.k - dt / CR.raise);
        if (fan.k <= 0) fan.dir = 0;
      }
      this.place(fan);
      if (!fan.dir && !fan.jumping) this.active.delete(fan);
    }
    this.bodies.instanceMatrix.needsUpdate = true;
    this.heads.instanceMatrix.needsUpdate = true;
    this.cards.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.texture?.dispose();
  }
}
