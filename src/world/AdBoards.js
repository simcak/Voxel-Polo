import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { toonFresh } from '../render/materials.js';
import { GLYPH_HEIGHT, LOGOS, drawArt, drawFitted, drawText, fitText, textWidth } from '../render/pixelFont.js';

const ADS = CONFIG.ads;
const P = CONFIG.palette;
const MARGIN = 0.12;             // share of the height kept free around an ad
const GAP = 1;                   // logo pixels between the logo and its text

/** Where the logo and the text of an ad go: side by side or stacked, as big as they fit a w × h box. */
function layout(logo, text, w, h) {
  const lw = logo[0].length;
  const lh = logo.length;
  const tw = textWidth(text);
  for (let s = Math.floor(Math.min(w / lw, h / lh)); s >= 1; s--) {
    const ts = Math.max(1, Math.floor(s / 2));
    const side = lw * s + GAP * s + tw * ts;
    if (side <= w) return { s, ts, width: side, height: lh * s, side: true };
    const stacked = lh * s + GAP * s + GLYPH_HEIGHT * ts;
    if (Math.max(lw * s, tw * ts) <= w && stacked <= h) return { s, ts, width: Math.max(lw * s, tw * ts), height: stacked, side: false };
  }
  return null;
}

/** Draws one ad into a width × height pixel canvas: its logo and text as big as they fit. */
function renderAd(ad, width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const g = canvas.getContext('2d');
  g.fillStyle = ad.background;
  g.fillRect(0, 0, width, height);
  const m = Math.round(height * MARGIN);
  const w = width - 2 * m;
  const h = height - 2 * m;
  const logo = LOGOS[ad.logo];
  const fit = logo && ad.text ? layout(logo, ad.text, w, h) : null;
  if (fit) {
    const x = m + Math.floor((w - fit.width) / 2);
    const y = m + Math.floor((h - fit.height) / 2);
    drawArt(g, logo, fit.side ? x : x + Math.floor((fit.width - logo[0].length * fit.s) / 2), y, ad.color, fit.s);
    const tx = fit.side ? x + (logo[0].length + GAP) * fit.s : x + Math.floor((fit.width - textWidth(ad.text) * fit.ts) / 2);
    const ty = fit.side ? y + fit.height - GLYPH_HEIGHT * fit.ts : y + (logo.length + GAP) * fit.s;
    drawText(g, ad.text, tx, ty, ad.color, fit.ts);
  } else if (logo) {
    const s = Math.max(1, Math.floor(Math.min(w / logo[0].length, h / logo.length)));
    drawArt(g, logo, Math.floor((width - logo[0].length * s) / 2), Math.floor((height - logo.length * s) / 2), ad.color, s);
  } else if (ad.text) {
    drawFitted(g, fitText(ad.text, w, h), m, m, w, h, ad.color);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  return tex;
}

/**
 * Advertising faces of an arena (big screens, banners). `slots` come from the arena's scenery:
 * [{ pos, yaw, width, height, lit? }]; lit faces (cloth) take the sun, screens glow by themselves.
 * They show CONFIG.ads in turn.
 */
export class AdBoards {
  constructor(world, slots = []) {
    this.textures = new Map();
    this.faces = slots.map((slot) => {
      const material = slot.lit ? toonFresh(P.paper) : new THREE.MeshBasicMaterial({ color: P.screen });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(slot.width, slot.height), material);
      mesh.position.copy(slot.pos);
      mesh.rotation.set(0, slot.yaw, 0);
      world.add(mesh);
      return { mesh, slot };
    });
    this.index = 0;
    this.timer = ADS.rotate;
    this.paint();
  }

  /** Every ad for every face is painted now (and again in a new language): nothing is drawn while the match runs. */
  paint() {
    for (let i = 0; i < ADS.list.length; i++) for (const { slot } of this.faces) this.texture(i, slot);
    this.show();
  }

  retext() {
    this.dispose();
    this.textures.clear();
    this.index %= Math.max(1, ADS.list.length);
    this.paint();
  }

  texture(index, slot) {
    const height = ADS.pixels;
    const width = Math.round((height * slot.width) / slot.height);
    const key = `${index}|${width}x${height}`;
    if (!this.textures.has(key)) this.textures.set(key, renderAd(ADS.list[index], width, height));
    return this.textures.get(key);
  }

  show() {
    if (!ADS.list.length) return;
    for (const { mesh, slot } of this.faces) {
      mesh.material.map = this.texture(this.index, slot);
      mesh.material.color.set('#ffffff');
      mesh.material.needsUpdate = true;
    }
  }

  update(dt) {
    if (ADS.list.length < 2 || !this.faces.length) return;
    this.timer -= dt;
    if (this.timer > 0) return;
    this.timer = ADS.rotate;
    this.index = (this.index + 1) % ADS.list.length;
    this.show();
  }

  dispose() {
    for (const t of this.textures.values()) t.dispose();
  }
}
