import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { TAU, lerp, smoothstep, seededRandom } from '../core/math.js';
import { toon, toonFresh, flat, unlit, pixelTexture, speckle } from '../render/materials.js';
import { createHoop } from '../render/models.js';
import { SUN_DIRECTION } from '../render/Renderer.js';
import { TEAM_IDS } from './Pitch.js';

const W = CONFIG.world;
const P = CONFIG.palette;
const dummy = new THREE.Object3D();
const color = new THREE.Color();
const hoopColor = new THREE.Color(P.hoop);
const blockedColor = new THREE.Color(P.hoopBlocked);

/** Builds one InstancedMesh from a list of { p, yaw, s, c } transforms. */
function instanced(geometry, material, items) {
  const mesh = new THREE.InstancedMesh(geometry, material, Math.max(1, items.length));
  mesh.count = items.length;
  items.forEach((it, i) => {
    dummy.position.copy(it.p);
    dummy.rotation.set(it.rx ?? 0, it.yaw ?? 0, 0);
    if (typeof it.s === 'number') dummy.scale.setScalar(it.s);
    else dummy.scale.set(...(it.s ?? [1, 1, 1]));
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    mesh.setColorAt(i, color.set(it.c ?? '#ffffff'));
  });
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  return mesh;
}

/** Flat ring of constant width that follows an ellipse (pitch markings). */
function ellipseRing(a, b, width, segments = 96) {
  const pts = [];
  const at = (t, off) => {
    const c = Math.cos(t);
    const s = Math.sin(t);
    const nl = Math.hypot(c / a, s / b);
    return [a * c + (c / a / nl) * off, b * s + (s / b / nl) * off];
  };
  for (let i = 0; i < segments; i++) {
    const t0 = (i / segments) * TAU;
    const t1 = ((i + 1) / segments) * TAU;
    const [ax, az] = at(t0, -width / 2);
    const [bx, bz] = at(t0, width / 2);
    const [cx, cz] = at(t1, -width / 2);
    const [dx, dz] = at(t1, width / 2);
    pts.push(ax, 0, az, dx, 0, dz, bx, 0, bz, ax, 0, az, cx, 0, cz, dx, 0, dz);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  g.computeVertexNormals();
  return g;
}

/** Static scenery plus its small ambient animations (clouds, flags, water, crowd). */
export class World {
  constructor(scene, pitch) {
    this.scene = scene;
    this.pitch = pitch;
    this.root = new THREE.Group();   // everything built here, so a new pitch size can replace it
    scene.add(this.root);
    this.rnd = seededRandom(W.seed);
    this.time = 0;
    this.cheer = { team: null, time: 0 };
    this.hoopViews = {};

    this.buildSky();
    this.buildGround();
    this.buildPitch();
    this.buildBenches();
    this.buildStands();
    this.buildTrees();
    this.buildMountains();
    this.buildClouds();
    this.buildPollen();
  }

  r(a = 0, b = 1) {
    return a + this.rnd() * (b - a);
  }

  add(...objects) {
    this.root.add(...objects);
  }

  /** Terrain height: flat inside the stadium, rolling hills outside, a lake to the south. */
  heightAt(x, z) {
    const S = this.pitch.stands;
    const e = Math.sqrt((x / S.a) ** 2 + (z / S.b) ** 2);
    const s = W.hills.scale;
    const n =
      Math.sin(x * s) * Math.cos(z * s * 1.3) +
      0.6 * Math.sin(x * s * 2.3 + 1.7) * Math.sin(z * s * 1.9 + 0.4) +
      0.3 * Math.sin((x + z) * s * 4.1);
    let h = ((n / 1.9) * 0.5 + 0.5) * W.hills.amplitude * smoothstep(1.15, 1.9, e);
    const L = this.pitch.lake;
    const d = ((x - L.x) / L.rx) ** 2 + ((z - L.z) / L.rz) ** 2;
    if (d < 1.6) h = lerp(-4, h, smoothstep(0.55, 1.6, d));
    return h;
  }

  /** Frees GPU memory before the world is rebuilt for another pitch size. */
  dispose() {
    this.scene.remove(this.root);
    this.root.traverse((o) => {
      o.geometry?.dispose();
      const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
      for (const m of mats) if (!m.userData.shared) {
        m.map?.dispose();
        m.dispose();
      }
    });
  }

  buildSky() {
    const geo = new THREE.SphereGeometry(1300, 24, 14);
    const top = new THREE.Color(P.skyTop);
    const horizon = new THREE.Color(P.skyHorizon);
    const pos = geo.attributes.position;
    const cols = [];
    for (let i = 0; i < pos.count; i++) {
      const t = Math.max(0, pos.getY(i) / 1300) ** 0.55;
      color.copy(horizon).lerp(top, t);
      cols.push(color.r, color.g, color.b);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    this.sky = new THREE.Mesh(
      geo,
      new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }),
    );
    this.sky.renderOrder = -2;

    this.sun = new THREE.Group();
    this.sun.add(new THREE.Mesh(new THREE.CircleGeometry(95, 10), unlit(P.sun, { fog: false, transparent: true, opacity: 0.35, depthWrite: false })));
    const disc = new THREE.Mesh(new THREE.CircleGeometry(58, 10), unlit(P.sun, { fog: false, depthWrite: false }));
    disc.position.z = 1;
    this.sun.add(disc);
    this.sun.renderOrder = -1;
    this.add(this.sky, this.sun);
  }

  buildGround() {
    const geo = new THREE.PlaneGeometry(W.groundSize, W.groundSize, W.groundSegments, W.groundSegments).rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setY(i, this.heightAt(pos.getX(i), pos.getZ(i)));
    const ground = geo.toNonIndexed();
    const gp = ground.attributes.position;
    const low = new THREE.Color(P.grass);
    const high = new THREE.Color(P.grassHigh);
    const sand = new THREE.Color(P.sand);
    const cols = new Float32Array(gp.count * 3);
    for (let i = 0; i < gp.count; i += 3) {
      const y = (gp.getY(i) + gp.getY(i + 1) + gp.getY(i + 2)) / 3;
      if (y < -0.6) color.copy(sand);
      else color.copy(low).lerp(high, Math.min(1, y / W.hills.amplitude) + this.r(-0.06, 0.06));
      for (let k = 0; k < 3; k++) cols.set([color.r, color.g, color.b], (i + k) * 3);
    }
    ground.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    ground.computeVertexNormals();
    this.add(new THREE.Mesh(ground, flat('#ffffff', { vertexColors: true })));

    const L = this.pitch.lake;
    const waterTex = pixelTexture(16, 16, (ctx, w, h, rnd) => {
      ctx.fillStyle = P.water;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = P.waterLight;
      for (let i = 0; i < 7; i++) ctx.fillRect(Math.floor(rnd() * w), Math.floor(rnd() * h), 3, 1);
    }, { repeat: [10, 5], seed: 3 });
    this.water = new THREE.Mesh(
      new THREE.CircleGeometry(1, 40).scale(L.rx * 1.25, L.rz * 1.25, 1).rotateX(-Math.PI / 2),
      flat('#ffffff', { map: waterTex }),
    );
    this.water.position.set(L.x, -1.1, L.z);
    this.add(this.water);
  }

  buildPitch() {
    const { a, b } = this.pitch.surface;
    const tex = pixelTexture(16, 16, (ctx, w, h, rnd) => {
      ctx.fillStyle = P.pitch;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = P.pitchStripe;
      ctx.fillRect(w / 2, 0, w / 2, h);
      speckle(ctx, w, h, rnd, P.grassDark, 10);
      speckle(ctx, w, h, rnd, P.grassHigh, 6);
    }, { repeat: [12, 6], seed: 11 });
    const surface = new THREE.Mesh(
      new THREE.CircleGeometry(1, 72).scale(a, b, 1).rotateX(-Math.PI / 2),
      flat('#ffffff', { map: tex, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
    );
    surface.position.y = 0.02;

    const lineMat = flat(P.pitchLine, { side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const lines = new THREE.Group();
    lines.position.y = 0.04;
    lines.add(new THREE.Mesh(ellipseRing(a - 1.5, b - 1.5, 0.9), lineMat));
    lines.add(new THREE.Mesh(ellipseRing(9, 9, 0.7, 40), lineMat));
    lines.add(new THREE.Mesh(new THREE.PlaneGeometry(0.7, (b - 1.5) * 2).rotateX(-Math.PI / 2), lineMat));
    // Shooting lines: goals only count from between the line and the hoops.
    const zoneX = Math.max(4, this.pitch.hoopX - CONFIG.rules.shootingLine);
    const zoneHalf = (b - 1.5) * Math.sqrt(Math.max(0, 1 - (zoneX / (a - 1.5)) ** 2));
    for (const side of [-1, 1]) {
      const zone = new THREE.Mesh(new THREE.PlaneGeometry(1.1, zoneHalf * 2).rotateX(-Math.PI / 2), lineMat);
      zone.position.x = side * zoneX;
      lines.add(zone);
    }
    this.add(surface, lines);

    for (const team of TEAM_IDS) {
      this.hoopViews[team] = this.pitch.defendedHoops(team).map((hoop) => {
        const view = createHoop(hoop, toonFresh(P.hoop));
        this.add(view.group);
        return { ...view, tint: 0, flash: 0 };
      });
    }
  }

  /** Blocked hoops glow red (0..1); `flash` adds a short pulse, e.g. when a shot bounces off. */
  setHoopTint(team, amount) {
    for (const v of this.hoopViews[team]) v.tint = amount;
  }

  flashHoop(team, index) {
    const v = this.hoopViews[team][index];
    if (v) v.flash = 1;
  }

  updateHoops(dt) {
    for (const views of Object.values(this.hoopViews)) {
      for (const v of views) {
        v.flash = Math.max(0, v.flash - dt * 1.5);
        const k = Math.max(v.tint, v.flash);
        v.ring.material.color.copy(hoopColor).lerp(blockedColor, k);
      }
    }
  }

  /** Penalty boxes: a floating wooden deck per team where a fouler sits out his time. */
  buildBenches() {
    const wood = toon(P.wood);
    const dark = toon(P.woodDark);
    for (const team of TEAM_IDS) {
      const T = CONFIG.teams[team];
      const spot = this.pitch.benchSpot(team);
      const box = new THREE.Group();
      box.position.set(spot.x, spot.y - 1.45, spot.z);
      box.rotation.y = Math.atan2(-spot.x, -spot.z); // open side faces the pitch
      const part = (mat, sx, sy, sz, x, y, z) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
        m.position.set(x, y, z);
        box.add(m);
      };
      // Open at the top, so the camera behind a benched rider still sees the match.
      part(wood, 5, 0.35, 3.4, 0, 0, 0);                       // deck
      part(dark, 5.2, 0.15, 0.2, 0, 0.45, 1.6);                // front rail
      for (const x of [-2.4, 2.4]) {
        part(dark, 0.2, 0.6, 0.2, x, 0.3, 1.6);                // rail posts
        part(dark, 0.22, 2.6, 0.22, x, 1.3, -1.6);             // corner posts…
        part(toon(T.light), 0.1, 0.6, 0.9, x, 2.3, -1.1);      // …with little team flags
      }
      part(toon(T.color), 5, 0.7, 0.14, 0, 0.55, -1.62);       // low back board in team colours
      part(toon(T.light), 5, 0.14, 0.16, 0, 0.95, -1.62);
      part(dark, 0.3, spot.y - 1.6, 0.3, 0, -(spot.y - 1.6) / 2 - 0.15, 0); // pole down to the grass
      this.add(box);
    }
  }

  buildStands() {
    const S = this.pitch.stands;
    const H = S.height;
    const teamAtSide = (side) => TEAM_IDS.find((t) => this.pitch.defendSide(t) === side);
    const boxes = [];
    const roofs = [];
    const drapes = [];
    const crowd = [];
    this.flags = [];
    const tower = new THREE.Object3D();
    const world = (x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(tower.matrixWorld);

    for (let i = 0; i < S.towers; i++) {
      const t = ((i + 0.5) / S.towers) * TAU;
      const x = Math.cos(t) * S.a;
      const z = Math.sin(t) * S.b;
      const teamId = x < -30 ? teamAtSide(-1) : x > 30 ? teamAtSide(1) : TEAM_IDS[i % 2];
      const T = CONFIG.teams[teamId];
      const yaw = Math.atan2(-x, -z);
      tower.position.set(x, 0, z);
      tower.rotation.set(0, yaw, 0);
      tower.updateMatrixWorld(true);

      boxes.push(
        { p: world(0, H / 2, 0), yaw, s: [7, H, 5], c: P.stand },
        { p: world(0, H + 0.5, 0.4), yaw, s: [8.4, 1, 6.6], c: P.standShade },
        { p: world(0, H + 1.25, -0.5), yaw, s: [8.4, 0.5, 4.8], c: P.standShade },
        { p: world(0, H + 1.75, -1.3), yaw, s: [8.4, 0.5, 3.2], c: P.standShade },
        { p: world(0, H + 2.9, -3.2), yaw, s: [8.4, 3.8, 0.4], c: T.color },
        { p: world(-4, H + 3.2, 3.4), yaw, s: [0.3, 4.4, 0.3], c: P.stand },
        { p: world(4, H + 3.2, 3.4), yaw, s: [0.3, 4.4, 0.3], c: P.stand },
        { p: world(0, H + 9.2, 0), yaw, s: [0.14, 2.8, 0.14], c: P.woodDark },
      );
      roofs.push({ p: world(0, H + 7.1, 0.2), yaw: yaw + Math.PI / 4, s: [6.6, 3.2, 6.6], c: T.color });
      drapes.push({ p: world(0, H * 0.55, 2.53), yaw, s: [5.2, H * 0.72, 1], c: T.color });
      this.flags.push({ p: world(0, H + 9.5, 0), yaw, phase: i * 0.7, c: T.light });

      const crowdColors = [T.color, T.light, T.shade, ...P.skin, P.stand];
      for (let row = 0; row < S.crowdRows; row++) {
        for (let col = 0; col < S.crowdCols; col++) {
          const lx = -3.3 + (col / (S.crowdCols - 1)) * 6.6 + this.r(-0.2, 0.2);
          const p = world(lx, H + 1.55 + row * 0.5, 2.6 - row * 1.5);
          crowd.push({ p, yaw, s: [0.9, 1.1, 0.9], c: crowdColors[Math.floor(this.r() * crowdColors.length)], team: teamId, phase: this.r(0, TAU) });
        }
      }
    }

    // Banner: team colour (instance tint) with a crest and a zig-zag hem.
    const drapeTex = pixelTexture(8, 16, (ctx, w, h) => {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#c9c9c9';
      ctx.fillRect(0, 0, w, 1);
      for (const [x, y, len] of [[3, 4, 2], [2, 5, 4], [1, 6, 6], [2, 7, 4], [3, 8, 2]]) ctx.fillRect(x, y, len, 1);
      for (let x = 0; x < w; x += 2) ctx.fillRect(x, h - 2 + (x % 4 ? 1 : 0), 2, 2);
    });
    const base = toon('#ffffff');
    this.add(
      instanced(new THREE.BoxGeometry(1, 1, 1), base, boxes),
      instanced(new THREE.ConeGeometry(1, 1, 4), base, roofs),
      instanced(new THREE.PlaneGeometry(1, 1), toonFresh('#ffffff', { map: drapeTex }), drapes),
    );
    this.flagMesh = instanced(new THREE.PlaneGeometry(1.8, 1).translate(0.9, 0.5, 0), toon('#ffffff', { side: THREE.DoubleSide }), this.flags);
    this.crowd = crowd;
    this.crowdMesh = instanced(new THREE.BoxGeometry(1, 1, 1), base, crowd);
    this.add(this.flagMesh, this.crowdMesh);
  }

  buildTrees() {
    const T = { ...W.trees, minRadius: W.trees.minRadius * this.pitch.scale, maxRadius: W.trees.maxRadius * this.pitch.scale };
    const L = this.pitch.lake;
    const S = this.pitch.stands;
    const pines = [];
    const rounds = [];
    const trunks = [];
    for (let tries = 0; pines.length + rounds.length < T.count && tries < T.count * 20; tries++) {
      const angle = this.r(0, TAU);
      const radius = Math.sqrt(this.r((T.minRadius / T.maxRadius) ** 2, 1)) * T.maxRadius;
      const x = Math.cos(angle) * radius * 1.25;
      const z = Math.sin(angle) * radius;
      if (((x - L.x) / L.rx) ** 2 + ((z - L.z) / L.rz) ** 2 < 1.9) continue;
      if ((x / S.a) ** 2 + (z / S.b) ** 2 < 1.7) continue;
      const y = this.heightAt(x, z);
      const s = this.r(0.8, 1.6);
      trunks.push({ p: new THREE.Vector3(x, y + s, z), s: [s, s, s], c: P.trunk });
      if (this.rnd() < 0.55) {
        pines.push({ p: new THREE.Vector3(x, y + s * 5.2, z), yaw: this.r(0, TAU), s, c: this.rnd() < 0.5 ? P.pine : P.leafDark });
      } else {
        rounds.push({ p: new THREE.Vector3(x, y + s * 4.2, z), yaw: this.r(0, TAU), s: [s, s * 0.9, s], c: this.rnd() < 0.5 ? P.leaf : P.leafDark });
      }
    }
    const base = toon('#ffffff');
    this.add(
      instanced(new THREE.CylinderGeometry(0.4, 0.55, 2, 5), base, trunks),
      instanced(new THREE.ConeGeometry(2.6, 7.5, 6), base, pines),
      instanced(new THREE.IcosahedronGeometry(3.3, 0), base, rounds),
    );
  }

  buildMountains() {
    const M = W.mountains;
    const positions = [];
    const colors = [];
    const rock = new THREE.Color(P.mountain);
    const snow = new THREE.Color(P.snow);
    const matrix = new THREE.Matrix4();
    for (let i = 0; i < M.count; i++) {
      const angle = (i / M.count) * TAU + this.r(-0.1, 0.1);
      const radius = this.r(M.minRadius, M.maxRadius) * (1 + (this.pitch.scale - 1) * 0.4);
      const h = this.r(M.minHeight, M.maxHeight);
      const cone = new THREE.ConeGeometry(h * this.r(0.8, 1.1), h, Math.floor(this.r(5, 8)), 3).toNonIndexed();
      matrix.compose(
        new THREE.Vector3(Math.cos(angle) * radius * 1.2, h / 2 - 12, Math.sin(angle) * radius),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0, this.r(0, TAU), 0)),
        new THREE.Vector3(1, 1, this.r(0.7, 1.2)),
      );
      cone.applyMatrix4(matrix);
      const p = cone.attributes.position;
      const snowLine = h * 0.62 - 12;
      for (let v = 0; v < p.count; v += 3) {
        const y = (p.getY(v) + p.getY(v + 1) + p.getY(v + 2)) / 3;
        const c = y > snowLine ? snow : rock;
        for (let k = 0; k < 3; k++) {
          positions.push(p.getX(v + k), p.getY(v + k), p.getZ(v + k));
          colors.push(c.r, c.g, c.b);
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    this.add(new THREE.Mesh(geo, flat('#ffffff', { vertexColors: true })));
  }

  buildClouds() {
    const C = W.clouds;
    this.clouds = [];
    const parts = [];
    for (let i = 0; i < C.count; i++) {
      const cloud = { x: this.r(-C.spread, C.spread), y: this.r(C.minY, C.maxY), z: this.r(-C.spread, C.spread), parts: [] };
      const n = Math.floor(this.r(4, 8));
      for (let k = 0; k < n; k++) {
        const part = {
          ox: this.r(-14, 14), oy: this.r(-2, 3), oz: this.r(-8, 8),
          s: [this.r(10, 24), this.r(4, 8), this.r(8, 15)],
          c: P.cloud,
        };
        cloud.parts.push(parts.length);
        parts.push({ ...part, p: new THREE.Vector3(), cloud });
      }
      this.clouds.push(cloud);
    }
    this.cloudParts = parts;
    // Unlit, with baked shading: bright tops, cool undersides (lights would tint them green/yellow).
    const cloudGeo = new THREE.BoxGeometry(1, 1, 1);
    const normals = cloudGeo.attributes.normal;
    const top = new THREE.Color(P.cloud);
    const under = new THREE.Color(P.cloudShade);
    const shade = [];
    for (let i = 0; i < normals.count; i++) {
      const ny = normals.getY(i);
      color.copy(top).lerp(under, ny > 0.5 ? 0 : ny < -0.5 ? 1 : 0.45); // top, underside, sides
      shade.push(color.r, color.g, color.b);
    }
    cloudGeo.setAttribute('color', new THREE.Float32BufferAttribute(shade, 3));
    this.cloudMesh = instanced(cloudGeo, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }), parts);
    this.cloudMesh.frustumCulled = false;
    this.add(this.cloudMesh);
    this.updateClouds(0);
  }

  buildPollen() {
    const n = W.pollen;
    const { a, b, top } = this.pitch.bounds;
    this.pollen = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) this.pollen.set([this.r(-a, a), this.r(1, top * 0.7), this.r(-b, b)], i * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pollen, 3).setUsage(THREE.DynamicDrawUsage));
    this.pollenPoints = new THREE.Points(geo, new THREE.PointsMaterial({ color: P.pollen, size: 0.22 }));
    this.pollenPoints.frustumCulled = false;
    this.add(this.pollenPoints);
  }

  /** Makes a team's fans jump for a few seconds. */
  celebrate(teamId, seconds = 3) {
    this.cheer.team = teamId;
    this.cheer.time = seconds;
  }

  updateClouds(dt) {
    const C = W.clouds;
    for (const cloud of this.clouds) {
      cloud.x += C.drift * dt;
      if (cloud.x > C.spread) cloud.x -= C.spread * 2;
    }
    this.cloudParts.forEach((part, i) => {
      dummy.position.set(part.cloud.x + part.ox, part.cloud.y + part.oy, part.cloud.z + part.oz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(...part.s);
      dummy.updateMatrix();
      this.cloudMesh.setMatrixAt(i, dummy.matrix);
    });
    this.cloudMesh.instanceMatrix.needsUpdate = true;
  }

  updateCrowd(dt) {
    const cheering = this.cheer.time > 0;
    if (!cheering && !this.crowdDirty) return;
    this.cheer.time -= dt;
    this.crowd.forEach((c, i) => {
      const jump = cheering && c.team === this.cheer.team ? Math.abs(Math.sin(this.time * 11 + c.phase)) * 0.9 : 0;
      dummy.position.set(c.p.x, c.p.y + jump, c.p.z);
      dummy.rotation.set(0, c.yaw, 0);
      dummy.scale.set(...c.s);
      dummy.updateMatrix();
      this.crowdMesh.setMatrixAt(i, dummy.matrix);
    });
    this.crowdMesh.instanceMatrix.needsUpdate = true;
    this.crowdDirty = cheering; // one more pass after cheering ends resets everyone
  }

  update(dt, camera) {
    this.time += dt;
    this.sky.position.copy(camera.position);
    this.sun.position.copy(camera.position).addScaledVector(SUN_DIRECTION, 1100);
    this.sun.lookAt(camera.position);

    this.updateClouds(dt);
    this.updateCrowd(dt);
    this.updateHoops(dt);

    this.flags.forEach((f, i) => {
      dummy.position.copy(f.p);
      dummy.rotation.set(0, f.yaw + Math.PI / 2 + Math.sin(this.time * 2.4 + f.phase) * 0.45, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      this.flagMesh.setMatrixAt(i, dummy.matrix);
    });
    this.flagMesh.instanceMatrix.needsUpdate = true;

    this.water.material.map.offset.x = (this.time * 0.02) % 1;

    const { a, b, top } = this.pitch.bounds;
    const p = this.pollen;
    for (let i = 0; i < p.length; i += 3) {
      p[i] += (0.6 + Math.sin(this.time * 0.5 + i) * 0.4) * dt;
      p[i + 1] += Math.sin(this.time * 0.8 + i * 1.7) * 0.25 * dt;
      p[i + 2] += Math.cos(this.time * 0.4 + i) * 0.3 * dt;
      if (p[i] > a) p[i] = -a;
      if (p[i + 1] < 1 || p[i + 1] > top) p[i + 1] = top * 0.35;
      if (Math.abs(p[i + 2]) > b) p[i + 2] *= -0.98;
    }
    this.pollenPoints.geometry.attributes.position.needsUpdate = true;
  }
}
