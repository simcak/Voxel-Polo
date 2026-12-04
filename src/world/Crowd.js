import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CONFIG } from '../config.js';
import { damp, pick, randIn } from '../core/math.js';
import { cardMaterial, crowdUniforms, fanMaterial } from '../render/crowdMaterial.js';
import { drawFitted, fitText } from '../render/pixelFont.js';

const CR = CONFIG.crowd;
const P = CONFIG.palette;
const ATLAS_WIDTH = 1024;
const PAD = 4;                   // pixels of background around every atlas region, so regions never bleed into each other
const LIGHT_BACKGROUND = 0.35;   // relative luminance above which a card gets dark letters
const PARTS = { body: 0, head: 1, armL: 2, armR: 3, hair: 4 }; // aPart of render/crowdMaterial.js
const MOOD_SPEED = 4;            // how fast the stands calm down or get going (cheer, excitement)
const HAIR_SINK = 0.3;           // share of the hair's height that sits on the head
const WAVE_FADE = 1;             // seconds a Mexican wave takes to swell and to die away
const dummy = new THREE.Object3D();
const color = new THREE.Color();

const fill = (text, team) => text.replaceAll('{team}', CONFIG.teams[team].name);

/** Dark or light letters, whichever reads better on `background`. */
function letterColor(background) {
  color.set(background).convertSRGBToLinear();
  const luminance = 0.2126 * color.r + 0.7152 * color.g + 0.0722 * color.b;
  return luminance > LIGHT_BACKGROUND ? P.ink : P.paper;
}

/** A box `size` round `at`, every corner of it marked as `part` of a fan. */
function box(size, at, part) {
  const g = new THREE.BoxGeometry(...size).translate(...at);
  g.setAttribute('aPart', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(part), 1));
  return g;
}

/** One fan facing +Z from his seat: a body and a head; `full` adds arms and a cap of hair (CONFIG.crowd.fan). */
function fanGeometry(full) {
  const F = CR.fan;
  const parts = [
    box([F.width, F.height, F.width * 0.8], [0, F.height / 2, 0], PARTS.body),
    box([F.head, F.head, F.head], [0, F.height + F.head / 2, 0], PARTS.head),
  ];
  if (full) {
    const [sx, sy] = F.shoulder;
    const hang = sy - F.arm[1] / 2;
    parts.push(box(F.arm, [sx, hang, 0], PARTS.armL), box(F.arm, [-sx, hang, 0], PARTS.armR));
    parts.push(box(F.hair, [0, F.height + F.head + F.hair[1] * (0.5 - HAIR_SINK), 0], PARTS.hair));
  }
  return mergeGeometries(parts);
}

/**
 * Fans on the stands of an arena. `sections` come from the arena's scenery:
 * [{ team, rows: [[{ pos, yaw, width? }]], card: [width, height] }] with rows from the front (lowest) to the
 * back and seats from left to right as seen from the pitch; `card` is the size of one mosaic card, `width`
 * (optional) stretches the card of one seat (curved rows).
 * Every now and then a whole section raises cards that together show a slogan (a mosaic), or a few fans raise small
 * signs; a Mexican wave runs round the stands. They watch the Comet and get up when it nears the goal their team
 * attacks; after a goal the scoring team's fans jump and show the goal mosaic, the others hang their heads. All the
 * moving happens in the graphics card (render/crowdMaterial.js): a frame only sets a few uniforms.
 */
export class Crowd {
  constructor(world, sections = []) {
    this.sections = sections;
    this.teams = world.pitch.teams;
    this.pitch = world.pitch;
    this.fans = [];
    this.time = 0;
    this.timer = randIn(CR.every);
    this.cheer = { team: null, time: 0 };
    this.wave = { timer: randIn(CR.wave.every), left: 0, length: 0 };
    for (const section of sections) {
      section.fans = [];
      section.rows.forEach((row, r) => row.forEach((seat, c) => {
        const fan = { index: this.fans.length, section, row: r, col: c, team: section.team, seat, phase: world.r(0, Math.PI * 2) };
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
    this.bodies.count = this.cards.count = Math.round(this.fans.length * share);
  }

  /** Fans with arms and hair (`full`), or just a body and a head (the graphics quality). */
  setDetail(full) {
    if (this.fans.length) this.bodies.geometry = full ? this.geometries.full : this.geometries.simple;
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

  // ── Meshes: the fans and the cards they hold, one instance each per seat ──
  buildMeshes(world) {
    const n = this.fans.length;
    this.uniforms = crowdUniforms();
    const attribute = (size, value = 0) => new THREE.InstancedBufferAttribute(new Float32Array(n * size).fill(value), size);
    this.look = attribute(4);                    // aFan: phase, team, skin, hair
    this.tiles = attribute(4);                   // aTile: the card's picture on the atlas
    this.raised = attribute(4, -CR.raise * 2);   // aCard: up from, down from (s, crowd time), width, height (m)
    this.lifts = attribute(1);                   // aLift: how high the card is held
    this.geometries = { simple: fanGeometry(false), full: fanGeometry(true) };
    for (const g of Object.values(this.geometries)) g.setAttribute('aFan', this.look);
    const plane = new THREE.PlaneGeometry(1, 1);
    for (const [name, attr] of [['aFan', this.look], ['aTile', this.tiles], ['aCard', this.raised], ['aLift', this.lifts]]) plane.setAttribute(name, attr);
    this.bodies = new THREE.InstancedMesh(this.geometries.simple, fanMaterial(this.uniforms), n);
    this.cards = new THREE.InstancedMesh(plane, cardMaterial(this.texture, this.uniforms), n);
    const choose = (list) => Math.floor(world.r(0, list.length)); // the same crowd on every load
    for (const fan of this.fans) {
      const T = CONFIG.teams[fan.team];
      const shirts = [T.color, T.color, T.light, T.shade, P.stand];
      dummy.position.copy(fan.seat.pos);
      dummy.rotation.set(0, fan.seat.yaw, 0);
      dummy.updateMatrix();
      this.bodies.setMatrixAt(fan.index, dummy.matrix);
      this.cards.setMatrixAt(fan.index, dummy.matrix);
      this.bodies.setColorAt(fan.index, color.set(shirts[choose(shirts)]));
      this.look.setXYZW(fan.index, fan.phase, this.teams.indexOf(fan.team), choose(P.skin), choose(P.hair));
    }
    for (const mesh of [this.bodies, this.cards]) {
      mesh.frustumCulled = false; // the instances spread far from the mesh origin
      world.add(mesh);
    }
  }

  // ── Cards ────────────────────────────────────────────────────────────────
  /** `fan` holds up the atlas `tile`, `size` × `width` metres, for `hold` seconds, `lift` metres over his seat. */
  raise(fan, tile, size, hold, lift = CR.card.lift, width = 1) {
    this.tiles.setXYZW(fan.index, ...tile);
    this.raised.setXYZW(fan.index, this.time, this.time + CR.raise + hold, size[0] * width, size[1]);
    this.lifts.setX(fan.index, lift);
    this.cardsChanged = true;
  }

  /** A whole section shows `message` together: every card is one tile of the picture. */
  mosaic(section, message, hold = randIn(CR.hold)) {
    const r = this.regions.get(`${section.shape}|${message}`);
    if (!r) return;
    const rows = section.rows.length;
    for (const fan of section.fans) {
      const tile = this.uv(r.x + fan.col * r.tw, r.y + (rows - 1 - fan.row) * r.th, r.tw, r.th);
      this.raise(fan, tile, section.card, hold, CR.card.lift, fan.seat.width ?? 1);
    }
  }

  /** A few fans of one team hold up small signs. */
  singles(team) {
    const fans = this.byTeam[team];
    const count = Math.round(fans.length * CR.singleShare);
    for (let i = 0; i < count; i++) {
      const r = this.regions.get(`${team}|sign|${pick(CR.signs)}`);
      this.raise(pick(fans), this.uv(r.x, r.y, r.w, r.h), CR.card.single, randIn(CR.hold), CR.card.singleLift);
    }
  }

  /** A section's mosaic or a few signs of one team. */
  holdUp() {
    const team = pick(this.teams);
    const sections = this.sections.filter((s) => s.team === team);
    if (!sections.length) return;
    if (Math.random() < CR.mosaicChance) this.mosaic(pick(sections), pick(CR.mosaics));
    else this.singles(team);
  }

  /** The scoring team's fans jump and every one of their sections shows the goal mosaic; the others hang their heads. */
  celebrate(team, seconds) {
    if (!this.fans.length) return;
    this.cheer = { team, time: seconds };
    for (const s of this.sections) if (s.team === team) this.mosaic(s, CR.goalMosaic, seconds);
  }

  /** A penalty shot: both ends of the stands answer with their own mosaic. */
  penalty(shooterTeam) {
    if (!this.fans.length) return;
    for (const s of this.sections) this.mosaic(s, s.team === shooterTeam ? CR.penaltyMosaics.shooter : CR.penaltyMosaics.keeper);
  }

  // ── Every frame: a few numbers ──────────────────────────────────────────
  /** `ball`: where the Comet is (null without one): heads follow it, a chance brings the attackers' fans up. */
  update(dt, ball = null) {
    if (!this.fans.length) return;
    const U = this.uniforms;
    this.time += dt;
    U.uTime.value = this.time;
    this.timer -= dt;
    if (this.timer <= 0) {
      this.timer = randIn(CR.every);
      this.holdUp();
    }
    this.cheer.time -= dt;
    const cheering = this.cheer.time > 0;
    this.teams.forEach((team, i) => {
      const cheer = cheering ? (team === this.cheer.team ? 1 : -1) : 0;
      const chance = ball ? 1 - Math.min(1, ball.distanceTo(this.pitch.attackedGoal(team)) / CR.excite) : 0;
      U.uCheer.value.setComponent(i, damp(U.uCheer.value.getComponent(i), cheer, MOOD_SPEED, dt));
      U.uExcite.value.setComponent(i, damp(U.uExcite.value.getComponent(i), cheering ? 0 : chance, MOOD_SPEED, dt));
    });
    if (ball) U.uFocus.value.copy(ball);
    this.updateWave(dt, cheering);
    if (this.cardsChanged) {
      for (const attr of [this.tiles, this.raised, this.lifts]) attr.needsUpdate = true;
      this.cardsChanged = false;
    }
  }

  /** Now and then a Mexican wave runs round the stands (not while a goal is cheered). */
  updateWave(dt, cheering) {
    const W = CR.wave;
    const w = this.wave;
    const u = this.uniforms.uWave.value;
    if (w.left > 0) {
      w.left -= dt;
      u.x += W.speed * dt;
      u.y = Math.min(1, (w.length - w.left) / WAVE_FADE, Math.max(0, w.left) / WAVE_FADE);
      return;
    }
    u.y = 0;
    if (cheering || (w.timer -= dt) > 0) return;
    w.timer = randIn(W.every);
    w.length = w.left = (W.laps * Math.PI * 2) / W.speed;
    u.x = Math.random() * Math.PI * 2;
  }

  dispose() {
    this.texture?.dispose();
    for (const g of Object.values(this.geometries ?? {})) g.dispose();
    this.bodies?.material.dispose();
    this.cards?.material.dispose();
  }
}
