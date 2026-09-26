import { CONFIG } from '../config.js';

const A = CONFIG.audio;

/**
 * Chiptune-style sound effects synthesised with WebAudio: no audio files to load.
 * Add a sound by adding an entry to RECIPES.
 */
const RECIPES = {
  catch: (s) => { s.tone(660, 0.07, 'square', 0.22); s.tone(990, 0.09, 'square', 0.18, 0.06); },
  throw: (s) => s.noise(0.22, 700, 2600, 0.3),
  pass: (s) => { s.tone(880, 0.06, 'square', 0.15); s.tone(1175, 0.08, 'square', 0.15, 0.06); },
  goal: (s) => {
    [523, 659, 784, 1046, 784, 1046].forEach((f, i) => s.tone(f, 0.12, 'square', 0.2, i * 0.09));
    s.noise(1.6, 900, 1400, 0.22, 0.1);
  },
  whistle: (s) => { s.tone(1900, 0.14, 'sine', 0.2); s.tone(1900, 0.3, 'sine', 0.2, 0.18); },
  countdown: (s) => s.tone(440, 0.12, 'square', 0.18),
  go: (s) => s.tone(880, 0.35, 'square', 0.2),
  stung: (s) => { s.tone(110, 0.3, 'triangle', 0.5, 0, 40); s.noise(0.18, 300, 200, 0.35); },
  hurl: (s) => { s.noise(0.08, 3200, 1400, 0.45); s.tone(320, 0.08, 'square', 0.18, 0, 520); },
  swing: (s) => s.noise(0.16, 500, 1800, 0.18),
  steal: (s) => s.tone(330, 0.14, 'square', 0.2, 0, 180),
  trick: (s) => s.tone(520, 0.16, 'square', 0.12, 0, 900),
  combo: (s) => { s.tone(700, 0.08, 'square', 0.12); s.tone(1050, 0.12, 'square', 0.12, 0.07); },
  key: (s) => s.tone(1400, 0.025, 'square', 0.06),
  keyError: (s) => s.tone(140, 0.09, 'sawtooth', 0.14),
  typeGood: (s) => [784, 988, 1175].forEach((f, i) => s.tone(f, 0.07, 'square', 0.13, i * 0.05)),
  typeBad: (s) => s.tone(300, 0.25, 'triangle', 0.18, 0, 120),
  glint: (s) => [1568, 2093, 2637, 3136].forEach((f, i) => s.tone(f, 0.08, 'triangle', 0.14, i * 0.06)),
  grabMiss: (s) => s.tone(240, 0.08, 'square', 0.1, 0, 160),
  victory: (s) => [523, 659, 784, 1046, 1318, 1568].forEach((f, i) => s.tone(f, 0.18, 'square', 0.18, i * 0.12)),
  click: (s) => s.tone(900, 0.03, 'square', 0.08),
  bump: (s) => { s.tone(160, 0.1, 'triangle', 0.3, 0, 90); s.noise(0.08, 500, 300, 0.2); },
  crash: (s) => { s.tone(90, 0.35, 'triangle', 0.5, 0, 35); s.noise(0.3, 700, 150, 0.35); },
  reach: (s) => s.noise(0.12, 1200, 2600, 0.12),
  spark: (s) => s.tone(1400, 0.05, 'square', 0.08, 0, 2100),
  turbo: (s) => { s.noise(0.35, 500, 3000, 0.25); s.tone(300, 0.3, 'sawtooth', 0.1, 0, 900); },
  bubble: (s) => s.tone(600, 0.12, 'sine', 0.2, 0, 1200),
  pop: (s) => { s.tone(900, 0.08, 'square', 0.2, 0, 200); s.noise(0.1, 2500, 800, 0.25); },
  denied: (s) => { s.tone(220, 0.12, 'square', 0.22); s.tone(165, 0.2, 'square', 0.22, 0.1); },
  codeFail: (s) => [523, 392, 262].forEach((f, i) => s.tone(f, 0.12, 'square', 0.18, i * 0.1)),
  aim: (s) => s.tone(1046, 0.06, 'triangle', 0.12),
  skid: (s) => s.noise(0.22, 1100, 500, 0.14),
  notice: (s) => s.tone(520, 0.07, 'triangle', 0.12),
  splash: (s) => { s.noise(0.35, 1800, 500, 0.32); s.tone(240, 0.14, 'sine', 0.12, 0, 110); },
};

export class Sfx {
  constructor(volume) {
    this.volume = volume;
    this.ctx = null;
  }

  /** Must be called from a user gesture (browsers block audio before that). */
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    this.ctx = new Ctx();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.volume;
    this.master.connect(this.ctx.destination);

    const length = this.ctx.sampleRate;
    this.noiseBuffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;

    // Continuous wind (scales with speed) and Stinger buzz (scales with danger).
    const wind = this.ctx.createBufferSource();
    wind.buffer = this.noiseBuffer;
    wind.loop = true;
    this.windFilter = this.ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 400;
    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0;
    wind.connect(this.windFilter).connect(this.windGain).connect(this.master);
    wind.start();

    const buzz = this.ctx.createOscillator();
    buzz.type = 'sawtooth';
    buzz.frequency.value = 95;
    const buzzFilter = this.ctx.createBiquadFilter();
    buzzFilter.type = 'lowpass';
    buzzFilter.frequency.value = 700;
    this.buzzGain = this.ctx.createGain();
    this.buzzGain.gain.value = 0;
    this.buzzOsc = buzz;
    buzz.connect(buzzFilter).connect(this.buzzGain).connect(this.master);
    buzz.start();
  }

  setVolume(v) {
    this.volume = v;
    if (this.master) this.master.gain.value = v;
  }

  play(name) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    RECIPES[name]?.(this);
  }

  /** wind01: flight speed 0..1+, buzz01: how close a hunting Stinger is. */
  ambience(wind01, buzz01) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.windGain.gain.setTargetAtTime(Math.min(1.2, wind01) * A.wind, t, 0.15);
    this.windFilter.frequency.setTargetAtTime(300 + wind01 * 900, t, 0.2);
    this.buzzGain.gain.setTargetAtTime(buzz01 * A.buzz, t, 0.08);
    this.buzzOsc.frequency.setTargetAtTime(80 + buzz01 * 60, t, 0.1);
  }

  tone(freq, dur, type, vol, delay = 0, slideTo = null) {
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain).connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  noise(dur, fromFreq, toFreq, vol, delay = 0) {
    const t = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 1.2;
    filter.frequency.setValueAtTime(fromFreq, t);
    filter.frequency.exponentialRampToValueAtTime(toFreq, t + dur);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filter).connect(gain).connect(this.master);
    src.start(t);
    src.stop(t + dur + 0.02);
  }
}
