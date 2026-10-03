import { CONFIG } from '../config.js';

const K = CONFIG.controls;
const TH = K.touchpadHint;
const MS = 1000;
const IS_LINUX = typeof navigator !== 'undefined' && /linux/i.test(navigator.userAgentData?.platform || navigator.platform || '') && !/android/i.test(navigator.userAgent);

/**
 * A printable character for the typing mini game. Symbols like & * [ ] { } \ # on Czech, German or
 * French keyboards need AltGr (reported as Ctrl + Alt) or Option on a Mac, so those count too;
 * only real shortcuts (Ctrl or ⌘ alone) are left to the browser.
 */
/** Keys typed into a text field or a list of the UI belong to it, not to the game. */
const isEditable = (target) => !!target && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));

function isTypedCharacter(e) {
  if (e.key.length !== 1 || e.isComposing) return false;
  const altGr = e.getModifierState?.('AltGraph') || (e.ctrlKey && e.altKey);
  if (e.metaKey) return false;
  return !e.ctrlKey || altGr;
}

/**
 * Keyboard + mouse state, read by controllers once per frame.
 * Actions are looked up by name in CONFIG.controls.keys, so rebinding is a config change.
 *
 * Mouse buttons are "logical": Ctrl/⌘ + left click counts as the right button (Mac trackpads),
 * and while a match runs, clicks anywhere on the page count (the HUD never swallows them).
 */
export class Input {
  constructor(surface) {
    this.surface = surface;           // element that receives pointer lock
    this.bindings = K.keys;
    this.down = new Set();
    this.pressed = new Set();
    this.buttons = new Set();
    this.buttonsPressed = new Set();
    this.buttonsReleased = new Set();
    this.rawToLogical = new Map();    // physical button → logical button, fixed at press time
    this.mouse = { dx: 0, dy: 0, x: 0, y: 0, px: 0, py: 0, inside: false };
    this.lookFrom = { x: 0, y: 0 };   // cursor position when a look button went down (joystick look)
    this.locked = false;
    this.lockErrors = 0;              // two refusals of a click in a row → fall back to joystick steering
    this.lockPending = false;
    this.lockByClick = false;         // the pending lock was asked for by a click (a key press may simply be refused)
    this.lastGesture = 'key';         // 'key' | 'mouse': what the player did last
    this.touchpad = { lastMove: -Infinity, since: null, steering: false, reported: false };
    this.onTouchpadQuiet = null;      // called once when a Linux touchpad seems to go off while keys are held
    this.lockedAt = 0;
    this.captureKeys = false;         // true while a match runs: keys and clicks belong to the game
    this.textHandler = null;          // set while a typing challenge runs
    this.onLockChange = null;
    this.onKey = null;                // raw key hook (pause etc.)
    this.bindListeners();
  }

  /** Clicks count when they hit the game surface, or anywhere while a match runs. */
  ownsEvent(e) {
    return this.captureKeys || e.target === this.surface;
  }

  bindListeners() {
    window.addEventListener('keydown', (e) => {
      this.lastGesture = 'key';
      if (isEditable(e.target)) return;
      if (this.textHandler && isTypedCharacter(e)) {
        e.preventDefault();
        if (!e.repeat) this.textHandler(e.key);
        return;
      }
      if (this.captureKeys && this.isBound(e.code)) e.preventDefault();
      if (!e.repeat) this.pressed.add(e.code);
      this.down.add(e.code);
      this.onKey?.(e.code);
    });
    window.addEventListener('keyup', (e) => this.down.delete(e.code));
    window.addEventListener('blur', () => this.releaseAll());

    window.addEventListener('mousedown', (e) => {
      this.lastGesture = 'mouse';
      if (!this.ownsEvent(e)) return;
      if (e.button === 1) e.preventDefault(); // no autoscroll on the middle button
      const ctrlClick = K.ctrlClickLook && e.button === 0 && (e.ctrlKey || e.metaKey);
      const button = ctrlClick ? K.freeLookButtons[0] ?? 2 : e.button;
      this.rawToLogical.set(e.button, button);
      this.buttons.add(button);
      this.buttonsPressed.add(button);
      if (K.freeLookButtons.includes(button)) {
        this.setCursor(e.clientX, e.clientY);
        this.lookFrom.x = this.mouse.x;
        this.lookFrom.y = this.mouse.y;
      }
    });
    window.addEventListener('mouseup', (e) => {
      const button = this.rawToLogical.get(e.button) ?? e.button;
      this.rawToLogical.delete(e.button);
      if (this.buttons.delete(button)) this.buttonsReleased.add(button);
    });
    window.addEventListener('contextmenu', (e) => {
      if (this.ownsEvent(e)) e.preventDefault();
    });
    window.addEventListener('mousemove', (e) => {
      // Some browsers report a large jump right after locking: skip it and clamp outliers.
      if (this.locked && performance.now() - this.lockedAt > 100) {
        this.mouse.dx += Math.max(-250, Math.min(250, e.movementX || 0));
        this.mouse.dy += Math.max(-250, Math.min(250, e.movementY || 0));
        if (e.movementX || e.movementY) this.touchpad.lastMove = performance.now();
      }
      this.setCursor(e.clientX, e.clientY);
    });
    // The cursor left the page: centre the joystick so the scooter does not keep turning.
    document.addEventListener('mouseout', (e) => {
      if (!e.relatedTarget) this.centreCursor();
    });

    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === this.surface;
      this.lockPending = false;
      if (this.locked) {
        this.lockErrors = 0;
        this.lockedAt = performance.now();
      }
      this.mouse.dx = this.mouse.dy = 0;
      this.onLockChange?.(this.locked);
    });
    document.addEventListener('pointerlockerror', () => this.lockRefused());
  }

  setCursor(clientX, clientY) {
    const rect = this.surface.getBoundingClientRect();
    const w = rect.width || window.innerWidth;
    const h = rect.height || window.innerHeight;
    this.mouse.px = clientX - rect.left;
    this.mouse.py = clientY - rect.top;
    this.mouse.x = Math.max(-1, Math.min(1, (this.mouse.px / w) * 2 - 1));
    this.mouse.y = Math.max(-1, Math.min(1, (this.mouse.py / h) * 2 - 1));
    this.mouse.inside = true;
  }

  centreCursor() {
    const rect = this.surface.getBoundingClientRect();
    this.mouse.x = this.mouse.y = 0;
    this.mouse.px = rect.width / 2;
    this.mouse.py = rect.height / 2;
    this.mouse.inside = false;
  }

  /** Only a refused click counts towards joystick steering: a browser may refuse a lock asked for by a key press. */
  lockRefused() {
    if (!this.lockPending) return; // the promise and the event report the same refusal
    this.lockPending = false;
    if (this.lockByClick) this.lockErrors++;
  }

  /** True when the mouse cannot be locked here, so the cursor steers like a joystick instead. */
  get lockFailed() {
    return !this.surface.requestPointerLock || this.lockErrors >= 2;
  }

  isBound(code) {
    return Object.values(this.bindings).some((codes) => codes.includes(code));
  }

  /** Pointer lock is optional: without it the mouse steers like a joystick. */
  requestLock() {
    if (this.locked || !this.surface.requestPointerLock) return;
    this.lockPending = true;
    this.lockByClick = this.lastGesture === 'mouse';
    try {
      const result = this.surface.requestPointerLock();
      if (result && typeof result.catch === 'function') result.catch(() => this.lockRefused());
    } catch {
      this.lockRefused(); // not allowed here (embedded frame, touch device)
    }
  }

  exitLock() {
    if (document.pointerLockElement) document.exitPointerLock();
  }

  /** Mouse steering without pointer lock: the cursor acts like a joystick around screen centre. */
  get joystickActive() {
    return !this.locked && this.lockFailed;
  }

  /** Any of the look buttons or the look key is held. */
  get lookHeld() {
    return K.freeLookButtons.some((b) => this.buttons.has(b)) || this.isDown('freeLook');
  }

  get lookPressed() {
    return K.freeLookButtons.some((b) => this.buttonsPressed.has(b)) || this.wasPressed('freeLook');
  }

  isDown(action) {
    return this.bindings[action]?.some((c) => this.down.has(c)) ?? false;
  }

  wasPressed(action) {
    return this.bindings[action]?.some((c) => this.pressed.has(c)) ?? false;
  }

  axis(negative, positive) {
    return (this.isDown(positive) ? 1 : 0) - (this.isDown(negative) ? 1 : 0);
  }

  mouseDown(button) {
    return this.buttons.has(button);
  }

  mousePressed(button) {
    return this.buttonsPressed.has(button);
  }

  mouseReleased(button) {
    return this.buttonsReleased.has(button);
  }

  takeMouseDelta() {
    const { dx, dy } = this.mouse;
    this.mouse.dx = this.mouse.dy = 0;
    return { dx, dy };
  }

  setTextHandler(fn) {
    this.textHandler = fn;
    if (fn) this.releaseKeys();
  }

  /** Keys only: a typing challenge must not stop a held look button. */
  releaseKeys() {
    this.down.clear();
  }

  releaseAll() {
    this.down.clear();
    for (const b of this.buttons) this.buttonsReleased.add(b);
    this.buttons.clear();
    this.rawToLogical.clear();
  }

  /**
   * Linux turns a touchpad off while keys are held ("disable while typing"), so steering stops the moment W goes down.
   * The mouse moved as the keys went down, then stayed still for touchpadHint.quietSec: onTouchpadQuiet, once.
   */
  watchTouchpad(now) {
    const t = this.touchpad;
    if (!IS_LINUX || t.reported || !this.locked) return;
    if (!this.down.size) {
      t.since = null;
      return;
    }
    if (t.since === null) {
      t.since = now;
      t.steering = now - t.lastMove < TH.activeSec * MS;
      return;
    }
    if (t.steering && now - t.lastMove > TH.quietSec * MS && now - t.since > TH.quietSec * MS) {
      t.reported = true;
      this.onTouchpadQuiet?.();
    }
  }

  endFrame() {
    this.watchTouchpad(performance.now());
    this.pressed.clear();
    this.buttonsPressed.clear();
    this.buttonsReleased.clear();
  }
}
