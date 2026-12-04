import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { CONFIG } from '../config.js';

const B = CONFIG.graphics.bloom;
const GR = CONFIG.graphics.grade;

/** The colour grade: a touch more colour and a darker rim round the picture (CONFIG.graphics.grade). */
const GradeShader = {
  uniforms: { tDiffuse: { value: null }, saturation: { value: GR.saturation }, vignette: { value: GR.vignette } },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float saturation;
    uniform float vignette;
    varying vec2 vUv;
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      float grey = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
      c.rgb = mix(vec3(grey), c.rgb, saturation);
      vec2 d = vUv - 0.5;
      c.rgb *= 1.0 - vignette * dot(d, d) * 2.0;
      gl_FragColor = c;
    }`,
};

/**
 * What happens to the picture after the scene is drawn: it is drawn with smooth edges (multisampling) into a buffer
 * that keeps colours brighter than white, everything brighter than `bloom.threshold` glows (jets, lights, seams), the
 * colours are graded and the result goes to the screen. A level without bloom and smooth edges (the lowest) has
 * nothing for those passes to do: it draws `direct`ly to the screen, which saves the buffer and two passes over every
 * pixel (a slow graphics chip feels that most); a dark rim of CSS (.stage.is-direct) stands in for the grade's.
 */
export class PostFX {
  constructor(renderer, scene, camera) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.direct = false;
    this.size = [1, 1];
    this.stale = false;           // the composer's buffers missed a resize while drawing directly
    this.composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
    // The scene is always drawn into the first buffer (the grade and the output pass swap the buffers twice a frame);
    // the second one only takes the graded flat picture, which has no edges to smooth: multisampling it costs for nothing.
    this.composer.renderTarget2.samples = 0;
    this.bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), B.strength, B.radius, B.threshold);
    this.composer.addPass(new RenderPass(scene, camera));
    this.composer.addPass(this.bloom);
    this.composer.addPass(new ShaderPass(GradeShader));
    this.composer.addPass(new OutputPass());
  }

  /** The buffer the scene is drawn into. */
  get sceneTarget() {
    return this.composer.renderTarget1;
  }

  /** A level of CONFIG.quality: `bloom` on or off, `msaa` samples of the smooth edges. */
  setQuality({ bloom, msaa }) {
    this.direct = !bloom && !msaa;
    if (!this.direct && this.stale) this.setSize(...this.size);
    this.bloom.enabled = bloom;
    const target = this.sceneTarget;
    if (target.samples === msaa) return;
    target.samples = msaa;
    target.dispose(); // built again with the new samples when next drawn to
  }

  setSize(width, height) {
    this.size = [width, height];
    this.stale = this.direct;
    if (!this.direct) this.composer.setSize(width, height);
  }

  render() {
    if (this.direct) this.renderer.render(this.scene, this.camera);
    else this.composer.render();
  }
}
