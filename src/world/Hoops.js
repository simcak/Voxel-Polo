import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { toonFresh, unlit } from '../render/materials.js';
import { damp } from '../core/math.js';
import { GLYPH_HEIGHT, drawText, textWidth } from '../render/pixelFont.js';
import { frameSize } from './Pitch.js';

const PC = CONFIG.pitch;
const P = CONFIG.palette;
const SEE = CONFIG.camera.seeThrough;
const FACE_PIXELS = 64;          // texture pixels across a target face
const FACE_OPACITY = 0.82;
const BAND = { gap: 0.12, tube: 0.16 }; // the team-coloured band around the frame (gap to it, half its thickness)
const GLOW = { height: 3.2, radius: 1.6, pad: 0.45, opacity: 0.45, pulse: 0.2, speed: 3.2 };
const FLASH_FADE = 1.5;          // a flash (a shot bouncing off) fades in this many seconds
const hoopColor = new THREE.Color(P.hoop);
const blockedColor = new THREE.Color(P.hoopBlocked);
const white = new THREE.Color('#ffffff');
const sight = new THREE.Line3();
const nearest = new THREE.Vector3();
const SNAP = 0.002;              // a blend this close to its goal jumps there (the target turns solid again exactly)

/** The target face: the zones of CONFIG.pitch.zones as diamonds from the centre out, points written on each ring. */
function faceTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = FACE_PIXELS;
  const g = canvas.getContext('2d');
  const c = FACE_PIXELS / 2;
  const zones = PC.zones;
  for (let y = 0; y < FACE_PIXELS; y++) {
    for (let x = 0; x < FACE_PIXELS; x++) {
      const d = (Math.abs(x + 0.5 - c) + Math.abs(y + 0.5 - c)) / c;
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

/** A flat diamond ring with half-diagonals `inner` and `outer`, `depth` thick, built facing +Z. */
function diamondRing(inner, outer, depth) {
  const diamond = (r, path) => {
    path.moveTo(r, 0);
    path.lineTo(0, r);
    path.lineTo(-r, 0);
    path.lineTo(0, -r);
    path.closePath();
    return path;
  };
  const shape = diamond(outer, new THREE.Shape());
  shape.holes.push(diamond(inner, new THREE.Path()));
  return new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false }).translate(0, 0, -depth / 2);
}

/**
 * The floating targets of both goals: a solid diamond frame with a team-coloured band and a hover glow under it,
 * and inside the frame the target face, which only the page's own player sees, on the rival targets,
 * while holding the Comet. Frames glow red when a shot from where that player is would not count. A target
 * standing between the camera and that player turns see-through, so the player never loses sight of their rider.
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
    const size = frameSize(hoop);
    const group = new THREE.Group();
    group.position.copy(pos);
    const facing = (-Math.sign(pos.x) * Math.PI) / 2; // frames and faces are built facing +Z; a target faces the pitch
    const upright = (mesh) => {
      mesh.rotation.y = facing;
      group.add(mesh);
      return mesh;
    };
    const frame = upright(new THREE.Mesh(diamondRing(size.inner, size.outer, 2 * rim), toonFresh(P.hoop)));
    const bandInner = size.outer + Math.SQRT2 * BAND.gap;
    const band = upright(new THREE.Mesh(diamondRing(bandInner, bandInner + 2 * Math.SQRT2 * BAND.tube, 2 * BAND.tube), toonFresh(CONFIG.teams[team].color)));
    const face = upright(new THREE.Mesh(
      new THREE.PlaneGeometry(2 * radius, 2 * radius),
      new THREE.MeshBasicMaterial({ map: this.texture, transparent: true, opacity: FACE_OPACITY, depthWrite: false, side: THREE.DoubleSide }),
    ));
    face.visible = false;
    // Hover glow: a small pad under the bottom corner and a cone of light widening down from it.
    const bottom = -size.outer;
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(GLOW.radius * 0.6, GLOW.radius * 0.8, GLOW.pad, 8), toonFresh(P.screen));
    pad.position.y = bottom - GLOW.pad / 2;
    const glow = new THREE.Mesh(
      new THREE.ConeGeometry(GLOW.radius, GLOW.height, 12, 1, true).translate(0, -GLOW.height / 2, 0),
      unlit(P.hoopGlow, { transparent: true, opacity: GLOW.opacity, depthWrite: false, side: THREE.DoubleSide }),
    );
    glow.position.y = bottom - GLOW.pad;
    group.add(pad, glow);
    // One sphere around the whole target, hover glow included: what the line of sight must pass clear of.
    const hang = (GLOW.pad + GLOW.height) / 2;
    const centre = pos.clone().setY(pos.y - hang);
    return { group, frame, face, glow, solids: [frame.material, band.material, pad.material], centre, reach: size.outer + hang, clear: 1, tint: 0, flash: 0 };
  }

  /** How solid a target is drawn (1, or SEE.opacity while it stands between the camera and the player). */
  setClear(v, clear) {
    v.clear = clear;
    const solid = clear === 1;
    for (const m of v.solids) {
      if (m.transparent === solid) {
        m.transparent = !solid;
        m.depthWrite = solid;
        m.needsUpdate = true; // an opaque material's shader ignores opacity
      }
      m.opacity = solid ? 1 : clear;
    }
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

  /**
   * `shooterTeam`: the team of the page's own player while holding the Comet (null otherwise).
   * `eye` and `focus`: the camera and the page's own rider (null without one), for the see-through targets.
   */
  update(dt, time, shooterTeam, eye = null, focus = null) {
    if (focus) sight.set(eye, focus);
    for (const [team, views] of Object.entries(this.views)) {
      const showFace = !!shooterTeam && team !== shooterTeam;
      for (const v of views) {
        const inTheWay = !!focus && sight.closestPointToPoint(v.centre, true, nearest).distanceTo(v.centre) < v.reach + SEE.margin;
        const goal = inTheWay ? SEE.opacity : 1;
        const clear = Math.abs(v.clear - goal) < SNAP ? goal : damp(v.clear, goal, SEE.speed, dt);
        if (clear !== v.clear) this.setClear(v, clear);
        v.flash = Math.max(0, v.flash - dt * FLASH_FADE);
        const k = Math.max(v.tint, v.flash);
        v.frame.material.color.copy(hoopColor).lerp(blockedColor, k);
        v.face.visible = showFace;
        if (showFace) {
          v.face.material.color.copy(white).lerp(blockedColor, v.tint);
          v.face.material.opacity = FACE_OPACITY * v.clear;
        }
        v.glow.material.opacity = v.clear * (GLOW.opacity + Math.sin(time * GLOW.speed + v.group.position.z) * GLOW.pulse * GLOW.opacity);
      }
    }
  }

  dispose() {
    this.texture.dispose();
  }
}
