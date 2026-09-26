import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { toon, toonFresh, unlit } from '../render/materials.js';
import { GLYPH_HEIGHT, drawText, textWidth } from '../render/pixelFont.js';

const PC = CONFIG.pitch;
const P = CONFIG.palette;
const FACE_PIXELS = 64;          // texture pixels across a target face
const FACE_OPACITY = 0.82;
const BAND = { gap: 0.12, tube: 0.16 }; // the team-coloured band around the frame
const GLOW = { height: 3.2, radius: 1.6, pad: 0.45, opacity: 0.45, pulse: 0.2, speed: 3.2 };
const FLASH_FADE = 1.5;          // a flash (a shot bouncing off) fades in this many seconds
const hoopColor = new THREE.Color(P.hoop);
const blockedColor = new THREE.Color(P.hoopBlocked);
const white = new THREE.Color('#ffffff');

/** The target face: the zones of CONFIG.pitch.zones as rings from the centre out, points written on each ring. */
function faceTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = FACE_PIXELS;
  const g = canvas.getContext('2d');
  const c = FACE_PIXELS / 2;
  const zones = PC.zones;
  for (let y = 0; y < FACE_PIXELS; y++) {
    for (let x = 0; x < FACE_PIXELS; x++) {
      const d = Math.hypot(x + 0.5 - c, y + 0.5 - c) / c;
      const zone = zones.find((z) => d <= z.within);
      if (!zone) continue;
      const inner = zones[zones.indexOf(zone) - 1]?.within ?? 0;
      const edge = (d - inner) * c < 1 || (zone.within - d) * c < 1; // one pixel of ink between two rings
      g.fillStyle = edge && inner > 0 ? P.ink : zone.color;
      g.fillRect(x, y, 1, 1);
    }
  }
  // Points on each ring, above the centre.
  zones.forEach((z, i) => {
    const inner = zones[i - 1]?.within ?? 0;
    const text = String(z.points);
    const mid = c - ((inner + z.within) / 2) * c;
    drawText(g, text, Math.round(c - textWidth(text) / 2), Math.round((i === 0 ? c : mid) - GLYPH_HEIGHT / 2), P.ink);
  });
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  return tex;
}

/**
 * The floating targets of both goals: a solid frame with a team-coloured band and a hover glow under it,
 * and inside the frame the target face, which only the page's own player sees, on the rival targets,
 * while holding the Comet. Frames glow red when a shot from where that player is would not count.
 */
export class Hoops {
  constructor(world) {
    this.texture = faceTexture();
    this.views = {};
    for (const team of world.pitch.teams) {
      this.views[team] = world.pitch.defendedHoops(team).map((hoop) => {
        const view = this.build(hoop);
        world.add(view.group);
        return view;
      });
    }
  }

  build(hoop) {
    const { pos, radius, rim, team } = hoop;
    const group = new THREE.Group();
    group.position.copy(pos);
    const facing = (-Math.sign(pos.x) * Math.PI) / 2; // rings and discs are built facing +Z; a target faces the pitch
    const upright = (mesh) => {
      mesh.rotation.y = facing;
      group.add(mesh);
      return mesh;
    };
    const frame = upright(new THREE.Mesh(new THREE.TorusGeometry(radius + rim, rim, 8, 36), toonFresh(P.hoop)));
    upright(new THREE.Mesh(new THREE.TorusGeometry(radius + 2 * rim + BAND.gap, BAND.tube, 5, 36), toon(CONFIG.teams[team].color)));
    const face = upright(new THREE.Mesh(
      new THREE.CircleGeometry(radius, 40),
      new THREE.MeshBasicMaterial({ map: this.texture, transparent: true, opacity: FACE_OPACITY, depthWrite: false, side: THREE.DoubleSide }),
    ));
    face.visible = false;
    // Hover glow: a small pad under the frame and a cone of light widening down from it.
    const bottom = -(radius + 2 * rim);
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(GLOW.radius * 0.6, GLOW.radius * 0.8, GLOW.pad, 8), toon(P.screen));
    pad.position.y = bottom - GLOW.pad / 2;
    const glow = new THREE.Mesh(
      new THREE.ConeGeometry(GLOW.radius, GLOW.height, 12, 1, true).translate(0, -GLOW.height / 2, 0),
      unlit(P.hoopGlow, { transparent: true, opacity: GLOW.opacity, depthWrite: false, side: THREE.DoubleSide }),
    );
    glow.position.y = bottom - GLOW.pad;
    group.add(pad, glow);
    return { group, frame, face, glow, tint: 0, flash: 0 };
  }

  /** Frames glow red (0..1) while a shot from where the player is would not count. */
  setTint(team, amount) {
    for (const v of this.views[team]) v.tint = amount;
  }

  /** A short red pulse, e.g. when a shot from the crease bounces off. */
  flash(team, index) {
    const v = this.views[team]?.[index];
    if (v) v.flash = 1;
  }

  /** `shooterTeam`: the team of the page's own player while holding the Comet (null otherwise). */
  update(dt, time, shooterTeam) {
    for (const [team, views] of Object.entries(this.views)) {
      const showFace = !!shooterTeam && team !== shooterTeam;
      for (const v of views) {
        v.flash = Math.max(0, v.flash - dt * FLASH_FADE);
        const k = Math.max(v.tint, v.flash);
        v.frame.material.color.copy(hoopColor).lerp(blockedColor, k);
        v.face.visible = showFace;
        if (showFace) v.face.material.color.copy(white).lerp(blockedColor, v.tint);
        v.glow.material.opacity = GLOW.opacity + Math.sin(time * GLOW.speed + v.group.position.z) * GLOW.pulse * GLOW.opacity;
      }
    }
  }

  dispose() {
    this.texture.dispose();
  }
}
