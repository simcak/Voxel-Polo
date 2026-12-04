import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { glowMaterial, pixelTexture, toonFresh, unlit } from '../render/materials.js';
import { paintIcon } from '../ui/icons.js';
import { damp } from '../core/math.js';
import { GLYPH_HEIGHT, drawText, textWidth } from '../render/pixelFont.js';
import { edgeDistance, gauge, offsetPolygon } from './polygon.js';

const PC = CONFIG.pitch;
const L = PC.goalLook;
const P = CONFIG.palette;
const SEE = CONFIG.camera.seeThrough;
const blockedFrame = new THREE.Color(L.blocked);
const blockedColor = new THREE.Color(P.goalBlocked);
const ICON_PIXELS = 8;           // a crest is 8 × 8 pixels (ui/icons.js)
const white = new THREE.Color('#ffffff');
const crossing = new THREE.Vector3();
const ledColor = new THREE.Color();
const dummy = new THREE.Object3D();
const SNAP = 0.002;              // a blend this close to its goal jumps there (the goal turns solid again exactly)

/** The goal face: the zones of CONFIG.pitch.zones as smaller copies of the <=>, points written on each ring. */
function faceTexture(shape) {
  const k = L.facePixels;
  const width = Math.round(2 * shape.halfWidth * k);
  const height = Math.round(2 * shape.halfHeight * k);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const g = canvas.getContext('2d');
  const zones = PC.zones;
  const ringPixels = shape.halfHeight * k; // pixels from the middle to the flat edge: one unit of the gauge
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const d = gauge(shape.faceEdges, (x + 0.5) / k - shape.halfWidth, shape.halfHeight - (y + 0.5) / k);
      const zone = zones.find((z) => d <= z.within);
      if (!zone) continue;
      const inner = zones[zones.indexOf(zone) - 1]?.within ?? 0;
      const edge = (d - inner) * ringPixels < 1 || (zone.within - d) * ringPixels < 1; // one pixel of ink between two rings
      g.fillStyle = edge && inner > 0 ? P.ink : zone.color;
      g.fillRect(x, y, 1, 1);
    }
  }
  // Points on each ring, above the middle.
  zones.forEach((z, i) => {
    const inner = zones[i - 1]?.within ?? 0;
    const text = String(z.points);
    const mid = height / 2 - ((inner + z.within) / 2) * ringPixels;
    drawText(g, text, Math.round(width / 2 - textWidth(text) / 2), Math.round((i === 0 ? height / 2 : mid) - GLYPH_HEIGHT / 2), P.ink);
  });
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  return tex;
}

/** A flat ring between two outlines ([u, v] corners), `depth` thick, built facing +Z. */
function polygonRing(inner, outer, depth) {
  const path = (points, p) => {
    points.forEach(([u, v], i) => p[i ? 'lineTo' : 'moveTo'](u, v));
    p.closePath();
    return p;
  };
  const shape = path(outer, new THREE.Shape());
  shape.holes.push(path(inner, new THREE.Path()));
  return new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false }).translate(0, 0, -depth / 2);
}

/**
 * The floating goals: a solid <=> frame with a team-coloured band and hover glows under it, and inside the frame
 * the goal face, which only the page's own player sees, on the rival goal, while holding the Comet. The frame glows
 * red when a shot from where that player is would not count. A goal standing between the camera and that player turns
 * see-through, so the player never loses sight of their rider.
 */
export class Goals {
  constructor(world) {
    const shape = world.pitch.goalShape;
    this.texture = faceTexture(shape);
    this.flagTime = { value: 0 }; // the flags wave in their vertex shader
    this.views = {};
    for (const team of world.pitch.teams) {
      const view = this.build(world.pitch.goalOf(team));
      world.add(view.group);
      this.views[team] = view;
    }
  }

  build(goal) {
    const { pos, rim, team, face, outer } = goal;
    const group = new THREE.Group();
    group.position.copy(pos);
    const facing = (-Math.sign(pos.x) * Math.PI) / 2; // frames and faces are built facing +Z; a goal faces the pitch
    const upright = (mesh) => {
      mesh.rotation.y = facing;
      group.add(mesh);
      return mesh;
    };
    const T = CONFIG.teams[team];
    const frame = upright(new THREE.Mesh(polygonRing(face, outer, 2 * rim), toonFresh(T.color)));
    const B = L.band;
    const bandInner = offsetPolygon(outer, B.gap);
    const band = upright(new THREE.Mesh(polygonRing(bandInner, offsetPolygon(bandInner, 2 * B.tube), 2 * B.tube), toonFresh(T.light)));
    const neon = upright(new THREE.Mesh(
      polygonRing(face, offsetPolygon(face, L.neon.width), 2 * (rim + L.neon.proud)),
      glowMaterial(CONFIG.teams[team].light, L.neon.glow),
    ));
    const leds = upright(this.buildLeds(face, outer, rim));
    const faceMesh = upright(new THREE.Mesh(
      new THREE.PlaneGeometry(2 * goal.halfWidth, 2 * goal.halfHeight),
      new THREE.MeshBasicMaterial({ map: this.texture, transparent: true, opacity: L.faceOpacity, depthWrite: false, side: THREE.DoubleSide }),
    ));
    faceMesh.visible = false;

    // Hover glows: small pads under the bottom edge, each with a cone of light widening down from it.
    const G = L.glow;
    const bottom = Math.min(...outer.map(([, v]) => v));
    const flat = Math.min(...outer.filter(([, v]) => v === bottom).map(([u]) => Math.abs(u))); // half the bottom edge
    const padMaterial = toonFresh(T.shade);
    const coneMaterial = unlit(T.light, { transparent: true, opacity: G.opacity, depthWrite: false, side: THREE.DoubleSide });
    const padGeometry = new THREE.CylinderGeometry(G.radius * 0.6, G.radius * 0.8, G.pad, 8);
    const glowGeometry = new THREE.ConeGeometry(G.radius, G.height, 12, 1, true).translate(0, -G.height / 2, 0);
    for (let k = 0; k < G.count; k++) {
      const across = G.count > 1 ? (k / (G.count - 1) - 0.5) * 2 * flat : 0;
      const holder = upright(new THREE.Group());
      const pad = new THREE.Mesh(padGeometry, padMaterial);
      pad.position.set(across, bottom - G.pad / 2, 0);
      const glow = new THREE.Mesh(glowGeometry, coneMaterial);
      glow.position.set(across, bottom - G.pad, 0);
      holder.add(pad, glow);
    }
    frame.castShadow = band.castShadow = true;
    const flags = this.buildFlags(team, outer, upright);
    return {
      group, frame, face: faceMesh, glowMaterial: coneMaterial, goal, leds, neon,
      teamColor: new THREE.Color(T.color),
      teamLight: new THREE.Color(T.light),
      solids: [frame.material, band.material, padMaterial, neon.material, leds.material, ...flags],
      bottom, flat,
      hang: bottom - G.pad - G.height,  // the lowest point of the glows (below the middle of the face)
      clear: 1, tint: 0, flash: 0, cheer: 0,
    };
  }

  /**
   * The team's flags on the top corners of the frame: a pole each and a cloth with the crest, hanging out to the side
   * and waving (in the vertex shader, goalLook.flags). Returns their materials (they fade with a see-through goal).
   */
  buildFlags(team, outer, upright) {
    const F = L.flags;
    const T = CONFIG.teams[team];
    const [w, h] = F.size;
    const [pw, ph] = [Math.round(w * F.pixels), Math.round(h * F.pixels)];
    const map = pixelTexture(pw, ph, (g) => {
      g.fillStyle = T.color;
      g.fillRect(0, 0, pw, ph);
      g.fillStyle = T.light;
      g.fillRect(0, ph - Math.max(1, Math.round(ph / 6)), pw, Math.max(1, Math.round(ph / 6)));
      const scale = Math.max(1, Math.floor((ph * 0.7) / ICON_PIXELS));
      paintIcon(g, T.crest, Math.round((pw - ICON_PIXELS * scale) / 2), Math.round((ph - ICON_PIXELS * scale) / 2), scale);
    });
    const cloth = toonFresh('#ffffff', { map, side: THREE.DoubleSide });
    cloth.onBeforeCompile = (shader) => {
      shader.uniforms.uFlagTime = this.flagTime;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uFlagTime;')
        .replace('#include <begin_vertex>', `vec3 transformed = vec3(position);
          transformed.z += sin(uv.x * ${(F.ripples * Math.PI * 2).toFixed(3)} - uFlagTime * ${F.speed.toFixed(3)}) * ${F.wave.toFixed(3)} * uv.x;`);
    };
    const pole = toonFresh(P.screen);
    const clothGeometry = new THREE.PlaneGeometry(w, h, 8, 1).translate(w / 2, -h / 2, 0);
    const poleGeometry = new THREE.CylinderGeometry(F.poleRadius, F.poleRadius, F.pole, 6).translate(0, F.pole / 2, 0);
    const top = Math.max(...outer.map(([, v]) => v));
    for (const [u] of outer.filter(([, v]) => v === top)) {
      const holder = upright(new THREE.Group());
      const inner = new THREE.Group(); // the cloth hangs outwards from the pole, away from the middle of the goal
      inner.position.set(u, top, 0);
      inner.rotation.y = u < 0 ? Math.PI : 0;
      const flag = new THREE.Mesh(clothGeometry, cloth);
      flag.position.y = F.pole;
      inner.add(new THREE.Mesh(poleGeometry, pole), flag);
      holder.add(inner);
    }
    return [cloth, pole];
  }

  /**
   * Chase lights: glowing cubes every `leds.spacing` m round the middle of the frame, on its front and its back. Their
   * colours are set every frame (update).
   */
  buildLeds(face, outer, rim) {
    const D = L.leds;
    const mid = face.map(([u, v], i) => [(u + outer[i][0]) / 2, (v + outer[i][1]) / 2]);
    const spots = [];
    mid.forEach(([u0, v0], i) => {
      const [u1, v1] = mid[(i + 1) % mid.length];
      const n = Math.max(1, Math.round(Math.hypot(u1 - u0, v1 - v0) / D.spacing));
      for (let k = 0; k < n; k++) spots.push([u0 + ((u1 - u0) * k) / n, v0 + ((v1 - v0) * k) / n]);
    });
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(D.size, D.size, D.size), new THREE.MeshBasicMaterial(), spots.length * 2);
    spots.forEach(([u, v], i) => {
      for (const [k, z] of [[0, rim], [1, -rim]]) {
        dummy.position.set(u, v, z);
        dummy.updateMatrix();
        mesh.setMatrixAt(i * 2 + k, dummy.matrix);
        mesh.setColorAt(i * 2 + k, ledColor.set('#ffffff'));
      }
    });
    mesh.userData.spots = spots.length;
    return mesh;
  }

  /** A wave of light runs round the frame; red while blocked or flashing, all bright for a moment after a goal. */
  updateLeds(v, time, red) {
    const D = L.leds;
    const n = v.leds.userData.spots;
    for (let i = 0; i < n; i++) {
      const wave = Math.max(0, Math.sin((i / n) * Math.PI * 2 * D.waves - time * D.speed)) ** D.sharp;
      ledColor.copy(v.teamLight).lerp(blockedColor, red).multiplyScalar(D.glow * (D.dim + (1 - D.dim) * Math.max(wave, v.cheer)));
      v.leds.setColorAt(i * 2, ledColor);
      v.leds.setColorAt(i * 2 + 1, ledColor);
    }
    v.leds.instanceColor.needsUpdate = true;
  }

  /** The goal just went in: its lights blaze for `leds.cheer` seconds. */
  cheer(team) {
    const v = this.views[team];
    if (v) v.cheer = 1;
  }

  /** How solid a goal is drawn (1, or SEE.opacity while it stands between the camera and the player). */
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

  /**
   * Runs `fn` while every goal is drawn see-through, then puts them back: a see-through goal needs other shaders, and
   * the page compiles them ahead with this (Game.applyQuality), not when a goal first gets in the way.
   */
  whileSeeThrough(fn) {
    const views = Object.values(this.views);
    const before = views.map((v) => v.clear);
    for (const v of views) this.setClear(v, SEE.opacity);
    fn();
    views.forEach((v, i) => this.setClear(v, before[i]));
  }

  /** The frame glows red (0..1) while a shot from where the player is would not count. */
  setTint(team, amount) {
    this.views[team].tint = amount;
  }

  /** A short red pulse, e.g. when a shot from the crease bounces off. */
  flash(team) {
    const v = this.views[team];
    if (v) v.flash = 1;
  }

  /**
   * Does the line of sight from `eye` to `focus` pass through the goal (its frame, face or glows) or within
   * SEE.margin of it?
   */
  inTheWay(v, eye, focus) {
    const x = v.goal.pos.x;
    const a = eye.x - x;
    const b = focus.x - x;
    if (Math.sign(a) === Math.sign(b) || a === b) return false;
    crossing.lerpVectors(eye, focus, a / (a - b));
    const u = crossing.z - v.goal.pos.z;
    const lift = crossing.y - v.goal.pos.y;
    if (edgeDistance(v.goal.outerEdges, u, lift) < SEE.margin) return true;
    return lift < v.bottom && lift > v.hang - SEE.margin && Math.abs(u) < v.flat + L.glow.radius + SEE.margin; // the glows under it
  }

  /**
   * `shooterTeam`: the team of the page's own player while holding the Comet (null otherwise).
   * `eye` and `focus`: the camera and the page's own rider (null without one), for the see-through goals.
   */
  update(dt, time, shooterTeam, eye = null, focus = null) {
    const G = L.glow;
    this.flagTime.value = time;
    for (const [team, v] of Object.entries(this.views)) {
      const showFace = !!shooterTeam && team !== shooterTeam;
      const want = focus && this.inTheWay(v, eye, focus) ? SEE.opacity : 1;
      const clear = Math.abs(v.clear - want) < SNAP ? want : damp(v.clear, want, SEE.speed, dt);
      if (clear !== v.clear) this.setClear(v, clear);
      v.flash = Math.max(0, v.flash - dt * L.flashFade);
      const k = Math.max(v.tint, v.flash);
      v.frame.material.color.copy(v.teamColor).lerp(blockedFrame, k);
      v.face.visible = showFace;
      if (showFace) {
        v.face.material.color.copy(white).lerp(blockedColor, v.tint);
        v.face.material.opacity = L.faceOpacity * v.clear;
      }
      v.glowMaterial.opacity = v.clear * (G.opacity + Math.sin(time * G.speed + v.group.position.x) * G.pulse * G.opacity);
      v.cheer = Math.max(0, v.cheer - dt / L.leds.cheer);
      this.updateLeds(v, time, k);
    }
  }

  dispose() {
    this.texture.dispose();
  }
}
