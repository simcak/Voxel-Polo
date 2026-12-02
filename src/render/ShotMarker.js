import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { shotCrossing } from '../rules/shots.js';
import { unlit } from './materials.js';

const SM = CONFIG.graphics.shotMarker;
const P = CONFIG.palette;
const SHOT_TIME = CONFIG.rules.shot.time;
const cross = new THREE.Vector3();
const reachable = new THREE.Color(P.highlight);
const outOfReach = new THREE.Color(P.danger);
const marker = () => unlit(P.highlight, { transparent: true, opacity: SM.opacity, depthTest: false, depthWrite: false, side: THREE.DoubleSide });

/**
 * For a player in goal: where the shot on its way will cross the goal plane, a ring the size of his catch radius with a
 * dot that grows as the shot comes. Bright while he is within reach of it (a dive's reach counts while diving), red
 * when he is not.
 */
export class ShotMarker {
  constructor() {
    this.ring = new THREE.Mesh(new THREE.RingGeometry(1 - SM.ring, 1, SM.segments), marker());
    this.dot = new THREE.Mesh(new THREE.CircleGeometry(SM.dot, SM.segments), marker());
    this.object = new THREE.Group().add(this.ring, this.dot);
    this.object.rotation.y = Math.PI / 2; // the goal plane spans y and z
    this.object.renderOrder = this.ring.renderOrder = this.dot.renderOrder = SM.renderOrder;
    this.object.visible = false;
  }

  update(ctx) {
    const p = ctx.player;
    const shot = p?.role === 'warden' && p.mode === 'fly' ? shotCrossing(ctx, p.team, cross) : null;
    const goal = shot && ctx.pitch.goalOf(p.team);
    const onGoal = !!shot && Math.abs(cross.z - goal.pos.z) < goal.halfWidth + SM.margin && Math.abs(cross.y - goal.pos.y) < goal.halfHeight + SM.margin;
    this.object.visible = onGoal;
    if (!onGoal) return;
    this.object.position.copy(cross);
    this.ring.scale.setScalar(p.roleCfg.catchRadius);
    this.dot.scale.setScalar(1 + (1 - shot.t / SHOT_TIME) * SM.grow);
    const inReach = p.pos.distanceTo(cross) < p.roleCfg.catchRadius * p.catchMultiplier + ctx.comet.radius;
    const color = inReach ? reachable : outOfReach;
    this.ring.material.color.copy(color);
    this.dot.material.color.copy(color);
  }
}
