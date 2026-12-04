import { CONFIG } from '../config.js';
import { clamp, pick } from '../core/math.js';

const T = CONFIG.typing;

/** 0..1 typing speed relative to the ideal characters per second. */
export function typingSpeed(length, seconds) {
  const cps = length / Math.max(0.05, seconds - T.reactionGrace);
  return clamp(cps / T.idealCharsPerSecond, 0, 1);
}

/** Quality 0..1 from accuracy and speed; the formula every typed action uses. */
export function typingQuality(length, errors, seconds) {
  const accuracy = length / (length + errors);
  return clamp(accuracy ** 1.5 * (0.4 + 0.6 * typingSpeed(length, seconds)), 0, 1);
}

export function gradeFor(quality) {
  return T.grades.find((g) => quality >= g.min)?.label ?? '';
}

/** A word of `minLength`..`maxLength` letters (not the last one). */
function wordOf(minLength, maxLength, previous) {
  let pool = T.words.filter((w) => w.length >= minLength && w.length <= maxLength && w !== previous);
  if (!pool.length) pool = T.words;
  return pick(pool);
}

/** Chooses a word whose length matches how far the ball has to travel. */
function wordFor(distance, previous) {
  const tier = T.tiers.find((t) => distance <= t.maxDistance) ?? T.tiers[T.tiers.length - 1];
  return wordOf(tier.minLength, tier.maxLength, previous);
}

/** The typing mini game: typos cost quality. Runs on real time, so any slow motion does not make it easier. */
export class TypingChallenge {
  constructor(input, events) {
    this.input = input;
    this.events = events;
    this.active = false;
    this.word = '';
    this.previous = '';
  }

  /**
   * kind: 'pass' | 'shot' | 'load' | 'climb'. The word comes from `length` ([min, max] letters) or else from a
   * `distance`. `limit`: seconds to type it (default: typing.timeLimit + perLetter per letter; Infinity: until
   * cancelled). onKey(typed, length) after every right letter; onDone(quality, { reason: 'done' | 'timeout', speed01 }).
   */
  start({ distance = 0, length = null, kind, label = '', limit = null, onKey = null, onDone }) {
    this.word = length ? wordOf(length[0], length[1], this.previous) : wordFor(distance, this.previous);
    this.previous = this.word;
    this.kind = kind;
    this.index = 0;
    this.errors = 0;
    this.elapsed = 0;
    this.limit = limit ?? T.timeLimit + this.word.length * T.perLetter;
    this.onKey = onKey;
    this.onDone = onDone;
    this.active = true;
    this.input.setTextHandler((ch) => this.type(ch));
    this.events.emit('typing:start', { word: this.word, kind, label });
  }

  type(ch) {
    if (!this.active) return;
    if (ch.toLowerCase() === this.word[this.index]) {
      this.index++;
      this.events.emit('typing:key', { index: this.index, correct: true });
      this.onKey?.(this.index, this.word.length);
      if (this.index >= this.word.length) this.finish('done');
      return;
    }
    this.errors++;
    this.events.emit('typing:key', { index: this.index, correct: false });
  }

  update(realDt) {
    if (!this.active) return;
    this.elapsed += realDt;
    if (this.elapsed >= this.limit) this.finish('timeout');
  }

  get timeLeft01() {
    return this.active ? clamp(1 - this.elapsed / this.limit, 0, 1) : 0;
  }

  finish(reason) {
    this.active = false;
    this.input.setTextHandler(null);
    const done = reason === 'done';
    const quality = done ? typingQuality(this.word.length, this.errors, this.elapsed) : 0;
    const speed01 = done ? typingSpeed(this.word.length, this.elapsed) : 0;
    const grade = done ? gradeFor(quality) : CONFIG.ui.texts.fumble;
    this.events.emit('typing:end', { quality, grade, reason, kind: this.kind, speed01 });
    const callback = this.onDone;
    this.onDone = null;
    callback?.(quality, { reason, speed01 });
  }

  /** Aborts without resolving (pause, stun, lost the ball). */
  cancel() {
    if (!this.active) return;
    this.active = false;
    this.onDone = null;
    this.input.setTextHandler(null);
    this.events.emit('typing:cancel', { kind: this.kind });
  }
}
