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

/** Chooses a word whose length matches how far the ball has to travel. */
function wordFor(distance, previous) {
  const tier = T.tiers.find((t) => distance <= t.maxDistance) ?? T.tiers[T.tiers.length - 1];
  let pool = T.words.filter((w) => w.length >= tier.minLength && w.length <= tier.maxLength && w !== previous);
  if (!pool.length) pool = T.words;
  return pick(pool);
}

/**
 * The typing mini game. Word mode: typos cost quality. Strict mode (code): exact characters,
 * the first typo ends it. Runs on real time, so any slow motion does not make it easier.
 */
export class TypingChallenge {
  constructor(input, events) {
    this.input = input;
    this.events = events;
    this.active = false;
    this.word = '';
    this.previous = '';
  }

  /**
   * kind: 'pass' | 'shot' | 'tame' | 'code'. Either `text` or a `distance` (picks a word).
   * onDone(quality, { reason: 'done' | 'timeout' | 'error', speed01 }).
   */
  start({ text, distance = 0, strict = false, limit, kind, label = '', onDone }) {
    this.word = text ?? wordFor(distance, this.previous);
    this.previous = this.word;
    this.strict = strict;
    this.kind = kind;
    this.index = 0;
    this.errors = 0;
    this.elapsed = 0;
    this.limit = limit ?? T.timeLimit + this.word.length * T.perLetter;
    this.onDone = onDone;
    this.active = true;
    this.input.setTextHandler((ch) => this.type(ch));
    this.events.emit('typing:start', { word: this.word, kind, label, strict });
  }

  type(ch) {
    if (!this.active) return;
    const expected = this.word[this.index];
    const ok = this.strict ? ch === expected : ch.toLowerCase() === expected;
    if (ok) {
      this.index++;
      this.events.emit('typing:key', { index: this.index, correct: true });
      if (this.index >= this.word.length) this.finish('done');
      return;
    }
    this.errors++;
    this.events.emit('typing:key', { index: this.index, correct: false });
    if (this.strict) this.finish('error');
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
