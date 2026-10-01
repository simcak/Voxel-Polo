import * as THREE from 'three';
import { CONFIG } from '../../config.js';
import { TAU, clamp, rightFromYaw } from '../../core/math.js';
import { flat, toon } from '../../render/materials.js';
import { Terrain } from '../Terrain.js';
import { ellipsePoint, ellipseWalk, instanced, inwardYaw } from '../geometry.js';

const P = CONFIG.palette;
// Tree models (metres, before the random size of each tree).
const TREE = { size: [0.8, 1.6], pineChance: 0.55, pineTop: 5.2, roundTop: 4.2, roundSquash: 0.9 };
const MOUNTAIN = { width: [0.8, 1.1], sides: [5, 8], depth: [0.7, 1.2], jitter: 0.1 };
const SCREEN = { leg: 0.7, legInset: 1.2, lift: 0.02 };
const STAND = { wall: 0.4, roofThickness: 0.35, board: 0.12, seatForward: 0.4 };
const MAST_LAMP = 0.85;                           // the glowing face of a mast's head, as a share of the head
const forwardOf = (yaw, out = new THREE.Vector3()) => out.set(Math.sin(yaw), 0, Math.cos(yaw));

/**
 * The meadow stadium: rolling hills, a lake, woods and mountains around a modest grandstand on the side
 * of the penalty boxes, with big screens for the ads on the other side.
 * Gives the World its crowd sections (`stands`) and ad faces (`adSlots`).
 */
export class Meadow {
  constructor(world, cfg) {
    this.terrain = new Terrain(cfg.terrain, world.pitch.scale);
    this.terrain.build(world);
    this.buildTrees(world, cfg);
    this.buildMountains(world, cfg.mountains);
    const benchSide = Math.sign(world.pitch.benchSpot(world.pitch.teams[0]).z) || 1;
    this.stands = this.buildGrandstand(world, cfg.grandstand, benchSide);
    this.adSlots = this.buildScreens(world, cfg.screens, -benchSide);
    this.lamps = this.buildMasts(world, cfg.masts);
  }

  update(dt, time) {
    this.terrain.update(time);
  }

  buildTrees(world, cfg) {
    const s = world.pitch.scale;
    const T = cfg.trees;
    const minR = T.minRadius * s;
    const maxR = T.maxRadius * s;
    const L = this.terrain.lake;
    const pines = [];
    const rounds = [];
    const trunks = [];
    for (let tries = 0; pines.length + rounds.length < T.count && tries < T.count * 20; tries++) {
      const angle = world.r(0, TAU);
      const radius = Math.sqrt(world.r((minR / maxR) ** 2, 1)) * maxR;
      const x = Math.cos(angle) * radius * T.stretch;
      const z = Math.sin(angle) * radius;
      if (L && ((x - L.x) / L.rx) ** 2 + ((z - L.z) / L.rz) ** 2 < T.lakeClear) continue;
      if (this.terrain.flatRatio(x, z) < T.clear) continue;
      const y = this.terrain.heightAt(x, z);
      const k = world.r(...TREE.size);
      trunks.push({ p: new THREE.Vector3(x, y + k, z), s: k, c: P.trunk });
      if (world.r() < TREE.pineChance) {
        pines.push({ p: new THREE.Vector3(x, y + k * TREE.pineTop, z), yaw: world.r(0, TAU), s: k, c: world.r() < 0.5 ? P.pine : P.leafDark });
      } else {
        rounds.push({ p: new THREE.Vector3(x, y + k * TREE.roundTop, z), yaw: world.r(0, TAU), s: [k, k * TREE.roundSquash, k], c: world.r() < 0.5 ? P.leaf : P.leafDark });
      }
    }
    const base = toon('#ffffff');
    world.add(
      instanced(new THREE.CylinderGeometry(0.4, 0.55, 2, 5), base, trunks),
      instanced(new THREE.ConeGeometry(2.6, 7.5, 6), base, pines),
      instanced(new THREE.IcosahedronGeometry(3.3, 0), base, rounds),
    );
  }

  buildMountains(world, M) {
    const positions = [];
    const colors = [];
    const rock = new THREE.Color(P.mountain);
    const snow = new THREE.Color(P.snow);
    const matrix = new THREE.Matrix4();
    const grow = 1 + (world.pitch.scale - 1) * M.follow;
    for (let i = 0; i < M.count; i++) {
      const angle = (i / M.count) * TAU + world.r(-MOUNTAIN.jitter, MOUNTAIN.jitter);
      const radius = world.r(M.minRadius, M.maxRadius) * grow;
      const h = world.r(M.minHeight, M.maxHeight);
      const cone = new THREE.ConeGeometry(h * world.r(...MOUNTAIN.width), h, Math.floor(world.r(...MOUNTAIN.sides)), 3).toNonIndexed();
      matrix.compose(
        new THREE.Vector3(Math.cos(angle) * radius * M.stretch, h / 2 - M.sink, Math.sin(angle) * radius),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0, world.r(0, TAU), 0)),
        new THREE.Vector3(1, 1, world.r(...MOUNTAIN.depth)),
      );
      cone.applyMatrix4(matrix);
      const p = cone.attributes.position;
      const snowLine = h * M.snowLine - M.sink;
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
    world.add(new THREE.Mesh(geo, flat('#ffffff', { vertexColors: true })));
  }

  /**
   * A classic stand of `blocks` straight blocks along the edge of the pitch on one side, stepping up and back,
   * each with a team-coloured roof and boards. Returns one crowd section per block.
   */
  buildGrandstand(world, G, side) {
    const pitch = world.pitch;
    const A = pitch.bounds.a + G.gap * pitch.scale;
    const B = pitch.bounds.b + G.gap * pitch.scale;
    const width = G.seats * G.seatWidth;
    const top = G.front + (G.rows - 1) * G.rowRise;
    const depth = G.rows * G.rowDepth;
    const roofDepth = depth * G.roof.cover;
    const roofY = top + G.roof.height;
    const boxes = [];
    const sections = [];
    const middle = (side * Math.PI) / 2;
    for (let k = 0; k < G.blocks; k++) {
      // Left to right as seen from the pitch is the direction of growing t on either side.
      const t = ellipseWalk(A, B, middle, (k - (G.blocks - 1) / 2) * (width + G.aisle));
      const front = ellipsePoint(A, B, t);
      const yaw = inwardYaw(A, B, t);
      const fwd = forwardOf(yaw);
      const left = rightFromYaw(yaw).negate(); // the fans' left = the right of someone on the pitch looking at them
      const team = pitch.teams.find((id) => pitch.defendSide(id) === Math.sign(front.x)) ?? pitch.teams[k % 2];
      const T = CONFIG.teams[team];
      const back = (d) => front.clone().addScaledVector(fwd, -d);
      const rows = [];
      for (let r = 0; r < G.rows; r++) {
        const y = G.front + r * G.rowRise;
        boxes.push({ p: back((r + 0.5) * G.rowDepth).setY(y / 2), yaw, s: [width, y, G.rowDepth], c: r % 2 ? P.standShade : P.stand });
        rows.push(Array.from({ length: G.seats }, (_, c) => ({
          pos: back((r + STAND.seatForward) * G.rowDepth).addScaledVector(left, (c + 0.5) * G.seatWidth - width / 2).setY(y),
          yaw,
        })));
      }
      boxes.push(
        { p: back(-STAND.board / 2).setY((G.front * 0.8) / 2), yaw, s: [width, G.front * 0.8, STAND.board], c: T.color },
        { p: back(-STAND.board / 2).setY(G.front * 0.9), yaw, s: [width, G.front * 0.2, STAND.board], c: T.light },
        { p: back(depth + STAND.wall / 2).setY(roofY / 2), yaw, s: [width, roofY, STAND.wall], c: P.standShade },
        { p: back(depth - roofDepth / 2).setY(roofY), yaw, s: [width, STAND.roofThickness, roofDepth], c: T.color },
      );
      sections.push({ team, rows, card: [G.seatWidth, G.rowRise] });
    }
    world.add(instanced(new THREE.BoxGeometry(1, 1, 1), toon('#ffffff'), boxes));
    return sections;
  }

  /** Big screens on legs along the other side, facing the pitch. Returns their ad faces. */
  buildScreens(world, S, side) {
    const pitch = world.pitch;
    const s = pitch.scale;
    const A = pitch.bounds.a + S.gap * s;
    const B = pitch.bounds.b + S.gap * s;
    const [w, h, lift, frame] = [S.width * s, S.height * s, S.lift * s, S.frame * s];
    const boxes = [];
    const slots = [];
    for (let k = 0; k < S.count; k++) {
      const x = (k - (S.count - 1) / 2) * S.spacing * s;
      const t = side * Math.acos(clamp(x / A, -1, 1));
      const base = ellipsePoint(A, B, t);
      const yaw = inwardYaw(A, B, t);
      const fwd = forwardOf(yaw);
      const right = rightFromYaw(yaw);
      const centreY = lift + h / 2;
      boxes.push({ p: base.clone().setY(centreY), yaw, s: [w + 2 * frame, h + 2 * frame, frame], c: P.screen });
      for (const dir of [-1, 1]) {
        boxes.push({ p: base.clone().addScaledVector(right, dir * (w / 2 - SCREEN.legInset * s)).setY(lift / 2), yaw, s: [SCREEN.leg * s, lift, SCREEN.leg * s], c: P.screen });
      }
      slots.push({ pos: base.clone().setY(centreY).addScaledVector(fwd, frame / 2 + SCREEN.lift), yaw, width: w, height: h });
    }
    world.add(instanced(new THREE.BoxGeometry(1, 1, 1), toon('#ffffff'), boxes));
    return slots;
  }

  /** Floodlight masts at the four corners of the pitch, their heads facing the middle. Returns the lamp faces. */
  buildMasts(world, M) {
    const pitch = world.pitch;
    const s = pitch.scale;
    const A = pitch.bounds.a + M.gap * s;
    const B = pitch.bounds.b + M.gap * s;
    const [hw, hh, hd] = M.head.map((v) => v * s);
    const height = M.height * pitch.heightScale;
    const parts = [];
    const lamps = [];
    for (const t of [M.angle, 180 - M.angle, 180 + M.angle, -M.angle].map((deg) => (deg * Math.PI) / 180)) {
      const base = ellipsePoint(A, B, t);
      const yaw = inwardYaw(A, B, t);
      const fwd = forwardOf(yaw);
      parts.push(
        { p: base.clone().setY(height / 2), yaw, s: [M.pole * s, height, M.pole * s], c: P.screen },
        { p: base.clone().setY(height + hh / 2), yaw, s: [hw, hh, hd], c: P.screen },
      );
      lamps.push({ p: base.clone().addScaledVector(fwd, hd / 2 + SCREEN.lift).setY(height + hh / 2), yaw, s: [hw * MAST_LAMP, hh * MAST_LAMP, SCREEN.lift] });
    }
    world.add(instanced(new THREE.BoxGeometry(1, 1, 1), toon('#ffffff'), parts));
    return lamps;
  }
}
