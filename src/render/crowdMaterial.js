import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { toonFresh } from './materials.js';

// The fans move in the graphics card: every fan's seat (instanceMatrix), team and looks (aFan) are written once, the
// cards a fan holds up (aCard, aTile) only when he raises one; every frame only a few numbers change (the uniforms of
// `crowdUniforms`). How they move: CONFIG.crowd; who does what: world/Crowd.js.

const CR = CONFIG.crowd;
const P = CONFIG.palette;
const CARD_FORWARD = 0.35;       // metres a card is held in front of the fan
const CARD_DROP = 0.6;           // metres a card rises while it is lifted

/** The numbers every fan reads each frame (world/Crowd.js sets them). Colours are in the renderer's working space. */
export function crowdUniforms() {
  const F = CR.fan;
  return {
    uTime: { value: 0 },
    uFocus: { value: new THREE.Vector3() },                      // what heads turn to (the Comet)
    uWave: { value: new THREE.Vector3(0, 0, CR.wave.width) },    // Mexican wave: its angle round the stands, strength, width
    uCheer: { value: new THREE.Vector2() },                      // per team: 1 jumping for joy … -1 heads down
    uExcite: { value: new THREE.Vector2() },                     // per team: 0 seated … 1 on their feet (a chance)
    uSkin: { value: P.skin.map((c) => new THREE.Color(c)) },
    uHair: { value: P.hair.map((c) => new THREE.Color(c)) },
    uBody: { value: new THREE.Vector4(F.shoulder[0], F.shoulder[1], F.height, F.armRest) }, // shoulder x, y; neck; arms at rest
    uMove: { value: new THREE.Vector4(F.bob, F.stand, CR.cheer.jump, CR.cheer.speed) },
    uCard: { value: new THREE.Vector3(CARD_FORWARD, CARD_DROP, CR.raise) },
  };
}

// How high a fan of `team` rises (bob, wave, a chance, a jump for joy) and how close the wave is: shared by bodies and cards.
const LIFT = /* glsl */ `
  uniform float uTime;
  uniform vec3 uWave;
  uniform vec2 uCheer;
  uniform vec2 uExcite;
  uniform vec4 uMove;
  attribute vec4 aFan; // phase, team (0, 1), skin, hair
  float fanCheer() { return aFan.y < 0.5 ? uCheer.x : uCheer.y; }
  float fanExcite() { return aFan.y < 0.5 ? uExcite.x : uExcite.y; }
  float fanWave() {
    vec3 seat = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    float d = abs(mod(atan(seat.z, seat.x) - uWave.x + PI, 2.0 * PI) - PI);
    return uWave.y * exp(-d * d / (uWave.z * uWave.z));
  }
  float fanRise(float wave) { return max(wave, fanExcite()) * uMove.y; }
  float fanLift(float wave) {
    float jump = max(fanCheer(), 0.0) * abs(sin(uTime * uMove.w + aFan.x)) * uMove.z;
    return sin(uTime * 1.7 + aFan.x) * uMove.x + fanRise(wave) + jump;
  }`;

/** A rotation of `p` round the x axis by `a` (a hanging arm swings forward, then up). */
const ROTATE_X = 'vec3 rotX(vec3 p, float a) { float c = cos(a); float s = sin(a); return vec3(p.x, p.y * c + p.z * s, -p.y * s + p.z * c); }';
const ROTATE_Y = 'vec3 rotY(vec3 p, float a) { float c = cos(a); float s = sin(a); return vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c); }';

/**
 * The fans' material: the parts of a fan (aPart: 0 body, 1 head, 2 left arm, 3 right arm, 4 hair) take the shirt
 * colour (instanceColor), the skin or the hair; arms go up for a wave, a chance or a goal (and clap a little), heads
 * follow the Comet and hang after a goal against.
 */
export function fanMaterial(uniforms) {
  const material = toonFresh('#ffffff');
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        ${LIFT}
        attribute float aPart;
        uniform vec3 uFocus;
        uniform vec3 uSkin[${P.skin.length}];
        uniform vec3 uHair[${P.hair.length}];
        uniform vec4 uBody;
        ${ROTATE_X}
        ${ROTATE_Y}`)
      .replace('#include <begin_vertex>', `
        vec3 transformed = vec3(position);
        float wave = fanWave();
        float cheer = fanCheer();
        float up = max(max(wave, max(cheer, 0.0)), fanExcite() * 0.7);
        if (aPart > 1.5 && aPart < 3.5) {
          float side = aPart < 2.5 ? 1.0 : -1.0;
          vec3 pivot = vec3(side * uBody.x, uBody.y, 0.0);
          float clap = fanExcite() * 0.25 * sin(uTime * 9.0 + aFan.x + side);
          transformed = pivot + rotX(transformed - pivot, mix(uBody.w, 2.9, up) + clap);
        } else if (aPart > 0.5) {
          vec3 seat = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
          vec3 to = uFocus - seat;
          vec3 ahead = normalize(instanceMatrix[2].xyz);
          vec3 side = normalize(instanceMatrix[0].xyz);
          float yaw = clamp(atan(dot(to, side), dot(to, ahead)), -1.2, 1.2);
          vec3 neck = vec3(0.0, uBody.z, 0.0);
          transformed = neck + rotY(rotX(transformed - neck, min(cheer, 0.0) * 0.7), yaw);
        }
        transformed.y += fanLift(wave);`)
      .replace('#include <color_vertex>', `#include <color_vertex>
        if (aPart > 0.5 && aPart < 1.5) vColor.rgb = uSkin[int(aFan.z)];
        else if (aPart > 3.5) vColor.rgb = uHair[int(aFan.w)];`);
  };
  return material;
}

/**
 * The cards held up: one atlas tile each (aTile = u, v, width, height in UV), raised from aCard.x to aCard.y seconds
 * (crowd time), aCard.z × aCard.w metres, held aLift metres over the seat; they rise with their fan, but held still
 * while he jumps, so a mosaic stays readable.
 */
export function cardMaterial(map, uniforms) {
  const material = new THREE.MeshBasicMaterial({ map });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        ${LIFT}
        uniform vec3 uCard;
        attribute vec4 aTile;
        attribute vec4 aCard;
        attribute float aLift;`)
      .replace('#include <uv_vertex>', '#include <uv_vertex>\n\tvMapUv = aTile.xy + uv * aTile.zw;')
      .replace('#include <begin_vertex>', `
        float k = smoothstep(aCard.x, aCard.x + uCard.z, uTime) * (1.0 - smoothstep(aCard.y, aCard.y + uCard.z, uTime));
        vec3 transformed = vec3(position.x * aCard.z * k, position.y * aCard.w * k + aLift - uCard.y * (1.0 - k) + fanRise(fanWave()), uCard.x);`);
  };
  return material;
}
