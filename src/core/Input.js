import { CONFIG } from '../config.js';

/**
 * Keyboard + mouse state, read by controllers once per frame.
 * Actions are looked up by name in CONFIG.controls.keys, so rebinding is a config change.
 */
export class Input {
  constructor(surface) {
    this.surface = surface;           // element that receives pointer lock
    this.bindings = CONFIG.controls.keys;
    this.down = new Set();
    this.pressed = new Set();
    this.buttons = new Set();
    this.buttonsPressed = new Set();
    this.buttonsReleased = new Set();
    this.mouse = { dx: 0, dy: 0, x: 0, y: 0 };
    this.locked = false;
    this.lockErrors = 0;              // two refusals in a row → fall back to joystick steering
    this.lockPending = false;
    this.lockedAt = 0;
    this.captureKeys = false;         // true while flying: stops the page from scrolling
    this.textHandler = null;          // set while a typing challenge runs
    this.onLockChange = null;
    this.onKey = null;                // raw key hook (pause etc.)
    this.bindListeners();
  }

  bindListeners() {
    window.addEventListener('keydown', (e) => {
      if (this.textHandler && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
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

    this.surface.addEventListener('mousedown', (e) => {
      this.buttons.add(e.button);
      this.buttonsPressed.add(e.button);
    });
    window.addEventListener('mouseup', (e) => {
      if (this.buttons.delete(e.button)) this.buttonsReleased.add(e.button);
    });
    window.addEventListener('mousemove', (e) => {
      // Some browsers report a large jump right after locking: skip it and clamp outliers.
      if (this.locked && performance.now() - this.lockedAt > 100) {
        this.mouse.dx += Math.max(-250, Math.min(250, e.movementX || 0));
        this.mouse.dy += Math.max(-250, Math.min(250, e.movementY || 0));
      }
      this.mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
      this.mouse.y = (e.clientY / window.innerHeight) * 2 - 1;
    });
    this.surface.addEventListener('contextmenu', (e) => e.preventDefault());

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

  lockRefused() {
    if (!this.lockPending) return; // the promise and the event report the same refusal
    this.lockPending = false;
    this.lockErrors++;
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
    if (fn) this.releaseAll();
  }

  releaseAll() {
    this.down.clear();
    for (const b of this.buttons) this.buttonsReleased.add(b);
    this.buttons.clear();
  }

  endFrame() {
    this.pressed.clear();
    this.buttonsPressed.clear();
    this.buttonsReleased.clear();
  }
}
