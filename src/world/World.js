import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { seededRandom } from '../core/math.js';
import { flat, toon, unlit, pixelTexture, speckle } from '../render/materials.js';
import { SUN_DIRECTION } from '../render/Renderer.js';
import { ellipseRing, instanced } from './geometry.js';
import { Hoops } from './Hoops.js';
import { Crowd } from './Crowd.js';
import { AdBoards } from './AdBoards.js';
import { SCENERY } from './arenas/index.js';

const W = CONFIG.world;
const P = CONFIG.palette;
const G = CONFIG.graphics;
const dummy = new THREE.Object3D();
const color = new THREE.Color();
const SKY_RADIUS = 1300;
const LINE = CONFIG.pitch.markings;
const LIFT = { surface: 0.02, lines: 0.04, foam: 0.01 };                           // layers over the grass (m)
const WATER_FLOW = [0.03, 0.015];  // how fast the shallow water drifts (texture repeats per second)

/**
 * Everything you see around the players: the sky, the pitch with its lines, water and targets, the penalty
 * boxes, the fans, the ad faces and the scenery of the arena (see arenas/). Built for one Pitch; another pitch
 * size or arena builds a new World. Also runs the small ambient animations.
 */
export class World {
  constructor(scene, pitch) {
    this.scene = scene;
    this.pitch = pitch;
    this.arena = CONFIG.arenas[pitch.arena];
    this.root = new THREE.Group();   // everything built here, so another pitch or arena can replace it
    scene.add(this.root);
    this.rnd = seededRandom(W.seed);
    this.time = 0;

    this.buildSky();
    this.buildPitch();
    this.hoops = new Hoops(this);
    this.buildBenches();
    this.scenery = new SCENERY[pitch.arena](this, this.arena);
    this.crowd = new Crowd(this, this.scenery.stands);
    this.ads = new AdBoards(this, this.scenery.adSlots);
    this.buildClouds();
    this.buildPollen();
  }

  r(a = 0, b = 1) {
    return a + this.rnd() * (b - a);
  }

  add(...objects) {
    this.root.add(...objects);
  }

  /** Frees GPU memory before the world is rebuilt for another pitch or arena. */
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
    this.hoops.dispose();
    this.crowd.dispose();
    this.ads.dispose();
  }

  /** Sky dome and sun; the arena may recolour the sky and the fog, and move the fog. */
  buildSky() {
    const sky = { top: P.skyTop, horizon: P.skyHorizon, fog: P.fog, fogNear: G.fogNear, fogFar: G.fogFar, ...this.arena.sky };
    this.scene.background.set(sky.horizon);
    this.scene.fog.color.set(sky.fog);
    this.scene.fog.near = sky.fogNear;
    this.scene.fog.far = sky.fogFar * (1 + (this.pitch.scale - 1) * G.fogGrow);
    const geo = new THREE.SphereGeometry(SKY_RADIUS, 24, 14);
    const top = new THREE.Color(sky.top);
    const horizon = new THREE.Color(sky.horizon);
    const pos = geo.attributes.position;
    const cols = [];
    for (let i = 0; i < pos.count; i++) {
      const t = Math.max(0, pos.getY(i) / SKY_RADIUS) ** 0.55;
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

  /** Mown grass with its markings, and the shallow water of both creases. */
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
    surface.position.y = LIFT.surface;

    const lineMat = flat(P.pitchLine, { side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const lines = new THREE.Group();
    lines.position.y = LIFT.lines;
    lines.add(new THREE.Mesh(ellipseRing(a - LINE.edge, b - LINE.edge, LINE.width), lineMat));
    lines.add(new THREE.Mesh(ellipseRing(LINE.centre, LINE.centre, LINE.centreWidth, 40), lineMat));
    lines.add(new THREE.Mesh(new THREE.PlaneGeometry(LINE.centreWidth, (b - LINE.edge) * 2).rotateX(-Math.PI / 2), lineMat));
    this.add(surface, lines);

    // The creases: shallow water between the crease line and the end of the pitch. No goals from here, slow going on foot.
    const depth = CONFIG.pitch.waterDepth;
    const zoneX = this.pitch.creaseX;
    const zoneHalf = (b - LINE.edge) * Math.sqrt(Math.max(0, 1 - (zoneX / (a - LINE.edge)) ** 2));
    const waterTex = pixelTexture(16, 16, (ctx, w, h, rnd) => {
      ctx.fillStyle = P.shallows;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = P.shallowsLight;
      for (let i = 0; i < 6; i++) ctx.fillRect(Math.floor(rnd() * w), Math.floor(rnd() * h), 3, 1);
      speckle(ctx, w, h, rnd, P.paper, 4);
    }, { repeat: [3, 6], seed: 5 });
    this.water = flat('#ffffff', { map: waterTex, transparent: true, opacity: 0.88 });
    const foam = flat(P.paper);
    const t0 = Math.acos(Math.min(1, zoneX / a));
    const steps = 24;
    for (const side of [-1, 1]) {
      const shape = new THREE.Shape();
      for (let k = 0; k <= steps; k++) {
        const t = -t0 + (2 * t0 * k) / steps;
        shape[k ? 'lineTo' : 'moveTo'](side * a * Math.cos(t), -b * Math.sin(t));
      }
      const pool = new THREE.Mesh(new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2), this.water);
      pool.position.y = depth;
      const edge = new THREE.Mesh(new THREE.PlaneGeometry(LINE.crease, zoneHalf * 2).rotateX(-Math.PI / 2), foam);
      edge.position.set(side * zoneX, depth + LIFT.foam, 0);
      this.add(pool, edge);
    }
  }

  /** Penalty boxes: a floating wooden deck per team where a fouler sits out his time. */
  buildBenches() {
    const wood = toon(P.wood);
    const dark = toon(P.woodDark);
    for (const team of this.pitch.teams) {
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

  /** The fans of a team jump and show the goal mosaic for a few seconds. */
  celebrate(teamId, seconds) {
    this.crowd.celebrate(teamId, seconds);
  }

  /** A penalty shot is on: both ends of the stands answer. */
  penalty(shooterTeam) {
    this.crowd.penalty(shooterTeam);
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

  /** `shooterTeam`: the team of the page's own player while holding the Comet (they see the target faces). */
  update(dt, camera, shooterTeam = null) {
    this.time += dt;
    this.sky.position.copy(camera.position);
    this.sun.position.copy(camera.position).addScaledVector(SUN_DIRECTION, 1100);
    this.sun.lookAt(camera.position);

    this.updateClouds(dt);
    this.hoops.update(dt, this.time, shooterTeam);
    this.crowd.update(dt);
    this.ads.update(dt);
    this.scenery.update?.(dt, this.time);
    this.water.map.offset.set((this.time * WATER_FLOW[0]) % 1, (this.time * WATER_FLOW[1]) % 1);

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
