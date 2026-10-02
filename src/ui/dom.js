// Keyboard and motion helpers for overlays and panels.

/** The player asked the system for less motion: skip animations that only decorate. */
export const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** The elements Tab reaches inside `root`, in order. */
export const focusables = (root) => [...root.querySelectorAll(FOCUSABLE)].filter((n) => n.offsetParent !== null || n === document.activeElement);

/** Focuses the first `[data-autofocus]` (or focusable) element inside `root`. */
export function focusFirst(root) {
  (root.querySelector('[data-autofocus]') ?? focusables(root)[0])?.focus({ preventScroll: true });
}

/**
 * Keeps Tab inside `root` while it is open and calls `onEscape` on Esc (when it returns true the Esc is used up).
 * Returns the function that releases it.
 */
export function trapFocus(root, onEscape) {
  const onKey = (e) => {
    if (e.key === 'Escape' && onEscape?.(e)) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    if (e.key !== 'Tab') return;
    const list = focusables(root);
    if (!list.length) return;
    const first = list[0];
    const last = list.at(-1);
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };
  root.addEventListener('keydown', onKey);
  return () => root.removeEventListener('keydown', onKey);
}
