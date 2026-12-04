import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { seededRandom } from '../core/math.js';
import { flat, toon, pixelTexture, speckle } from '../render/materials.js';
import { createWaterMaterial } from '../render/water.js';
import { DRAW_ORDER } from '../render/Renderer.js';
import { Daylight } from '../render/Daylight.js';
import { ellipseRing, instanced } from './geometry.js';
import { Goals } from './Goals.js';
import { Crowd } from './Crowd.js';
import { AdBoards } from './AdBoards.js';
import { SCENERY } from './arenas/index.js';

const W = CONFIG.world;
const P = CONFIG.palette;
const G = CONFIG.graphics;
const DL = CONFIG.daylight;
const dummy = new THREE.Object3D();
const color = new THREE.Color();
const lampOff = new THREE.Color(DL.lamps.off);
const lampOn = new THREE.Color(DL.lamps.on);
const LINE = CONFIG.pitch.markings;
const GRASS = CONFIG.pitch.grass;
const NOON = DL.keys.find((k) => k.day);

/**
 * Everything you see around the players: the sky through the day and night, the pitch with its lines, water and
 * goals, the penalty boxes, the fans, the ad faces, the scenery of the arena (see arenas/) and its lights at night.
 * Built for one Pitch; another pitch size or arena builds a new World. Also runs the small ambient animations.
 */
export class World {
  constructor(scene, pitch, lights) {
    this.scene = scene;
    this.pitch = pitch;
    this.arena = CONFIG.arenas[pitch.arena];
    this.root = new THREE.Group();   // everything built here, so another pitch or arena can replace it
    scene.add(this.root);
    this.outside = new THREE.Group(); // the land round an arena with a city: hidden while the arena hides it (see City)
    this.root.add(this.outside);
    this.lights = lights;
    this.rnd = seededRandom(W.seed);
    this.time = 0;
    this.night = 0;

    this.buildFog();
    this.daylight = new Daylight(this, lights, this.arena.sky);
    this.buildPitch();
    this.goals = new Goals(this);
    this.buildBenches();
    this.scenery = new SCENERY[pitch.arena](this, this.arena);
    this.crowd = new Crowd(this, this.scenery.stands);
    this.ads = new AdBoards(this, this.scenery.adSlots);
    this.buildClouds();
    this.buildPollen();
    this.buildNightLights(this.scenery.lamps ?? []);
    this.root.traverse((o) => o.isMesh && (o.receiveShadow = true)); // the sun's shadows fall on all of it
  }

  r(a = 0, b = 1) {
    return a + this.rnd() * (b - a);
  }

  add(...objects) {
    this.root.add(...objects);
  }

  /** Adds the land outside the arena (the city, its ground): left out of a frame the arena's walls hide it from. */
  addOutside(...objects) {
    this.outside.add(...objects);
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
    this.goals.dispose();
    this.crowd.dispose();
    this.ads.dispose();
  }

  /** How far the fog starts and ends (the arena may move it; a bigger pitch pushes it out). Its colour follows the day. */
  buildFog() {
    const sky = { fogNear: G.fogNear, fogFar: G.fogFar, ...this.arena.sky };
    this.scene.fog.near = sky.fogNear;
    this.fogFar = sky.fogFar * (1 + (this.pitch.scale - 1) * G.fogGrow);
    this.scene.fog.far = this.fogFar;
  }

  /**
   * The graphics quality (CONFIG.quality.levels): how far the camera and the fog reach, how many fans, stars and
   * pollen are drawn. The city details follow `cityDetail` through update().
   */
  /** Another language: the fans' cards and the ads are painted again in it. */
  retext() {
    this.crowd.retext();
    this.ads.retext();
  }

  applyQuality(q, camera) {
    this.scene.fog.far = this.fogFar * q.viewFar;
    camera.far = (this.arena.view?.far ?? G.far) * q.viewFar;
    camera.updateProjectionMatrix();
    this.crowd.setShare(q.crowd);
    this.crowd.setDetail(q.crowdDetail);
    this.daylight.stars.geometry.setDrawRange(0, Math.round(this.daylight.stars.geometry.attributes.position.count * q.stars));
    this.pollenPoints.geometry.setDrawRange(0, Math.round((this.pollen.length / 3) * q.pollen));
  }

  /**
   * At night: a floodlight high over the middle of the pitch, its cone just covering the flight area, and the lamps of
   * the arena (`lamps`: [{ p, s, yaw }] from the scenery) glowing.
   */
  buildNightLights(lamps) {
    const FL = DL.floodlight;
    const height = FL.height * this.pitch.heightScale;
    const reach = Math.max(this.pitch.bounds.a, this.pitch.bounds.b) * FL.spill;
    this.floodlight = new THREE.SpotLight(FL.color, 0, 0, Math.atan(reach / height), FL.penumbra, 0);
    this.floodlight.position.set(0, height, 0);
    this.floodlight.target.position.set(0, 0, 0);
    this.add(this.floodlight, this.floodlight.target);
    this.lampMaterial = new THREE.MeshBasicMaterial({ color: DL.lamps.off });
    if (lamps.length) this.add(instanced(new THREE.BoxGeometry(1, 1, 1), this.lampMaterial, lamps.map((l) => ({ ...l, c: '#ffffff' }))));
  }

  /** Clouds take the colour of the sky's light (white by day, glowing at dusk, dark at night). */
  tintClouds(tint) {
    this.cloudMesh.material.color.copy(tint);
  }

  /**
   * Mown grass with its markings, and the shallow water of both creases. All of it lies flat on the ground and is
   * painted over it layer by layer (DRAW_ORDER), so nothing here flickers, however far away.
   */
  buildPitch() {
    const { a, b } = this.pitch.surface;
    const TX = CONFIG.pitch.texture;
    // Mown stripes of fine pixel grass: blades darker and lighter than the turf, a few clover leaves and daisies.
    const tex = pixelTexture(GRASS.pixels, GRASS.pixels, (ctx, w, h, rnd) => {
      ctx.fillStyle = P.pitch;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = P.pitchStripe;
      ctx.fillRect(w / 2, 0, w / 2, h);
      for (let i = 0; i < w * h * GRASS.blades; i++) {
        const x = Math.floor(rnd() * w);
        const y = Math.floor(rnd() * h);
        const light = x < w / 2;                     // the light stripe gets darker blades, the dark one lighter
        ctx.fillStyle = rnd() < 0.7 ? (light ? P.pitchStripe : P.pitch) : light ? P.grassDark : P.grassHigh;
        ctx.fillRect(x, y, 1, rnd() < 0.5 ? 2 : 1); // a blade is one or two pixels tall
      }
      speckle(ctx, w, h, rnd, P.leafDark, w * h * GRASS.clover);
      speckle(ctx, w, h, rnd, P.paper, w * h * GRASS.daisies);
    }, { repeat: [(2 * a) / TX.grass, (2 * b) / TX.grass], seed: 11 });
    tex.anisotropy = GRASS.anisotropy;
    const surface = new THREE.Mesh(
      new THREE.CircleGeometry(1, 72).scale(a, b, 1).rotateX(-Math.PI / 2),
      flat('#ffffff', { map: tex, depthTest: false, depthWrite: false }),
    );
    surface.renderOrder = DRAW_ORDER.grass;
    this.add(surface);

    const lineMat = flat(P.pitchLine, { side: THREE.DoubleSide, depthTest: false, depthWrite: false });
    for (const lineGeo of [
      ellipseRing(a - LINE.edge, b - LINE.edge, LINE.width),
      ellipseRing(LINE.centre, LINE.centre, LINE.centreWidth, 40),
      new THREE.PlaneGeometry(LINE.centreWidth, (b - LINE.edge) * 2).rotateX(-Math.PI / 2),
    ]) {
      const line = new THREE.Mesh(lineGeo, lineMat);
      line.renderOrder = DRAW_ORDER.lines;
      this.add(line);
    }

    // The creases: shallow water between the crease line and the end of the pitch. No goals from here, slow going on foot.
    // The crease line is in the colour of the team whose goal it guards.
    const depth = CONFIG.pitch.waterDepth;
    const zoneX = this.pitch.creaseX;
    const zoneHalf = (b - LINE.edge) * Math.sqrt(Math.max(0, 1 - (zoneX / (a - LINE.edge)) ** 2));
    this.water = createWaterMaterial();

    const t0 = Math.acos(Math.min(1, zoneX / a));
    const steps = 24;
    for (const side of [-1, 1]) {
      const team = this.pitch.teams.find((t) => this.pitch.defendSide(t) === side);
      const foam = flat(CONFIG.teams[team].color, { transparent: true }); // drawn with the transparent water, after it
      const shape = new THREE.Shape();
      for (let k = 0; k <= steps; k++) {
        const t = -t0 + (2 * t0 * k) / steps;
        shape[k ? 'lineTo' : 'moveTo'](side * a * Math.cos(t), -b * Math.sin(t));
      }
      const pool = new THREE.Mesh(new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2), this.water);
      pool.position.y = depth;
      pool.renderOrder = DRAW_ORDER.water;
      const edge = new THREE.Mesh(new THREE.PlaneGeometry(LINE.crease, zoneHalf * 2).rotateX(-Math.PI / 2), foam);
      edge.position.set(side * zoneX, depth, 0);
      edge.renderOrder = DRAW_ORDER.foam;
      this.add(pool, edge);
    }
  }

  /** Penalty boxes: the solid parts the Pitch defines (open at the top, so the camera still sees the match). */
  buildBenches() {
    const colors = (team) => ({ wood: P.wood, woodDark: P.woodDark, team: CONFIG.teams[team].color, teamLight: CONFIG.teams[team].light });
    for (const box of this.pitch.solids) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(box.half.x * 2, box.half.y * 2, box.half.z * 2), toon(colors(box.team)[box.color]));
      mesh.position.copy(box.center);
      mesh.rotation.y = box.yaw;
      this.add(mesh);
    }
  }

  /** The clouds of every arena (CONFIG.world.clouds), with the arena's own changes. */
  buildClouds() {
    const C = (this.cloudCfg = { ...W.clouds, ...this.arena.clouds });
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

  /** The clouds drift slowly and far away: they move every `clouds.every` seconds, not every frame. */
  updateClouds(dt) {
    const C = this.cloudCfg;
    this.cloudWait = (this.cloudWait ?? 0) + dt;
    if (this.cloudWait < C.every) return;
    const step = this.cloudWait;
    this.cloudWait = 0;
    for (const cloud of this.clouds) {
      cloud.x += C.drift * step;
      if (cloud.x > C.spread) cloud.x -= C.spread * 2;
    }
    this.cloudParts.forEach((part, i) => {
      dummy.position.set(part.cloud.x + part.ox, part.cloud.y + part.oy, part.cloud.z + part.oz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.fromArray(part.s);
      dummy.updateMatrix();
      this.cloudMesh.setMatrixAt(i, dummy.matrix);
    });
    this.cloudMesh.instanceMatrix.needsUpdate = true;
  }

  /**
   * `dayTime`: the time of day (0..1). `shooterTeam`: the team of the page's own player while holding the Comet (they
   * see the goal faces). `focus`: the page's own rider (null in menus), whom the goals never hide from the camera.
   * `detail`: metres round the camera within which a city gets its details (see render/Quality). `roam`: riding round
   * the city (free flight), where its whole land is drawn; a match and the menu draw it lighter. `ball`: where the
   * Comet is (the fans watch it).
   */
  update(dt, camera, { dayTime, shooterTeam = null, focus = null, detail = 0, roam = false, ball = null }) {
    this.time += dt;
    this.daylight.update(dayTime, camera);
    this.night = this.daylight.night;
    this.floodlight.intensity = DL.floodlight.intensity * this.night;
    this.lampMaterial.color.copy(lampOff).lerp(lampOn, this.night).multiplyScalar(1 + (DL.lamps.glow - 1) * this.night);

    this.updateClouds(dt);
    this.goals.update(dt, this.time, shooterTeam, camera.position, focus);
    this.crowd.update(dt, ball);
    this.ads.update(dt);
    this.scenery.update?.(dt, this.time, this.night, { camera, detail, roam, reach: this.scene.fog.far });
    this.water.uniforms.time.value = this.time;
    const { hemi, sun } = this.lights;     // the water is not lit: it takes the light of the sky and of the sun
    this.water.uniforms.light.value.copy(hemi.color).multiplyScalar(hemi.intensity / NOON.hemi);
    this.water.uniforms.sun.value = Math.min(1, sun.intensity / NOON.lightIntensity) * (1 - this.night);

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
