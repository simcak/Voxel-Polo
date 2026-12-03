import * as THREE from 'three';
import { CONFIG } from '../config.js';

// The shallow water of the creases: waves of light and dark in pixels of `pixel` metres, brighter crests and glints
// of the sun that sparkle (they are brighter than white, so they bloom). Every frame set `uniforms.time` and the
// light of the sky (`light`: 1 at noon) and of the sun (`sun`: 0..1), which the water takes (it is not lit).
// How it looks: CONFIG.pitch.water.

const W = CONFIG.pitch.water;
const P = CONFIG.palette;

export function createWaterMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...THREE.UniformsLib.fog,
      time: { value: 0 },
      light: { value: new THREE.Color(1, 1, 1) },
      sun: { value: 1 },
      deep: { value: new THREE.Color(W.deep) },
      shallow: { value: new THREE.Color(P.shallows) },
      crest: { value: new THREE.Color(P.shallowsLight) },
      glint: { value: new THREE.Color(P.paper).multiplyScalar(W.glint) },
      opacity: { value: W.opacity },
    },
    vertexShader: /* glsl */ `
      varying vec2 vGround;
      #include <fog_pars_vertex>
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vGround = world.xz;
        vec4 mvPosition = viewMatrix * world;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      uniform float time;
      uniform vec3 deep;
      uniform vec3 shallow;
      uniform vec3 crest;
      uniform vec3 glint;
      uniform float opacity;
      uniform vec3 light;
      uniform float sun;
      varying vec2 vGround;
      #include <fog_pars_fragment>
      void main() {
        vec2 p = floor(vGround / ${W.pixel.toFixed(3)}) * ${W.pixel.toFixed(3)} * ${W.scale.toFixed(3)}; // whole pixels
        float t = time * ${W.speed.toFixed(3)};
        float wave = sin(p.x * 1.3 + t * 1.1) * cos(p.y * 1.7 - t * 0.9)
                   + 0.5 * sin((p.x + p.y) * 2.3 + t * 1.7)
                   + 0.25 * sin(p.x * 4.1 - p.y * 3.7 - t * 2.3);
        float k = wave * 0.3 + 0.5;
        vec3 c = mix(deep, shallow, smoothstep(0.15, 0.7, k));
        c = mix(c, crest, smoothstep(0.8, 0.95, k) * 0.8);
        float spark = pow(max(0.0, sin(p.x * 9.0 + t * 3.0) * sin(p.y * 8.0 - t * 2.4)), 90.0);
        c = c * light + glint * spark * sun;
        gl_FragColor = vec4(c, opacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
    transparent: true,
    depthWrite: false,
    fog: true,
  });
}
