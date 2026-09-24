import { CONFIG } from '../config.js';
import { clamp, pick } from '../core/math.js';

const T = CONFIG.typing;

/** Quality 0..1 from accuracy and speed; the formula the typed pass/shot/swat uses. */
export function typingQuality(length, errors, seconds) {
  const accuracy = length / (length + errors);
  const cps = length / Math.max(0.05, seconds - T.reactionGrace);
  const speed = clamp(cps / T.idealCharsPerSecond, 0, 1);
  return clamp(accuracy ** 1.5 * (0.4 + 0.6 * speed), 0, 1);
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
 * The type-to-pass mini game. Time slows down, a word appears, the player types it.
 * Runs on real (unscaled) time so slow motion does not make it easier.
 */
export class TypingChallenge {
  constructor(input, events) {
    this.input = input;
    this.events = events;
    this.active = false;
    this.word = '';
    this.previous = '';
  }

  /** kind: 'pass' | 'shot' | 'swat'; label: who or what the ball is going to (shown in the HUD). */
  start({ distance, kind, label = '', onDone }) {
    this.word = wordFor(distance, this.previous);
    this.previous = this.word;
    this.kind = kind;
    this.index = 0;
    this.errors = 0;
    this.elapsed = 0;
    this.limit = T.timeLimit + this.word.length * T.perLetter;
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
      if (this.index >= this.word.length) this.finish(false);
    } else {
      this.errors++;
      this.events.emit('typing:key', { index: this.index, correct: false });
    }
  }

  update(realDt) {
    if (!this.active) return;
    this.elapsed += realDt;
    if (this.elapsed >= this.limit) this.finish(true);
  }

  get timeLeft01() {
    return this.active ? clamp(1 - this.elapsed / this.limit, 0, 1) : 0;
  }

  finish(timedOut) {
    this.active = false;
    this.input.setTextHandler(null);
    const quality = timedOut ? 0 : typingQuality(this.word.length, this.errors, this.elapsed);
    const grade = timedOut ? CONFIG.ui.texts.fumble : gradeFor(quality);
    this.events.emit('typing:end', { quality, grade, timedOut, kind: this.kind });
    const done = this.onDone;
    this.onDone = null;
    done?.(quality, timedOut);
  }

  /** Aborts without resolving (pause, stun, lost the ball). */
  cancel() {
    if (!this.active) return;
    this.active = false;
    this.onDone = null;
    this.input.setTextHandler(null);
    this.events.emit('typing:cancel', {});
  }
}
