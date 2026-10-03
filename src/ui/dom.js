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

const EDITABLE = ['INPUT', 'TEXTAREA', 'SELECT'];
const STEPS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

/** Columns of the grid `node` sits in (1 outside a grid). */
function gridColumns(node) {
  const style = node?.parentElement && getComputedStyle(node.parentElement);
  return style?.display === 'grid' ? style.gridTemplateColumns.split(' ').filter(Boolean).length : 1;
}

/**
 * Arrow keys move the focus among the buttons of `root` (left / right one step, up / down a row of its grid). Text
 * fields keep their arrows. Returns the function that releases it.
 */
export function arrowNav(root) {
  const onKey = (e) => {
    const step = STEPS[e.key];
    const target = e.target;
    if (!step || e.altKey || e.ctrlKey || e.metaKey || EDITABLE.includes(target.tagName) || target.isContentEditable) return;
    const list = focusables(root);
    const at = list.indexOf(target);
    if (at < 0) return;
    const [dx, dy] = step;
    const next = list[Math.max(0, Math.min(list.length - 1, at + dx + dy * gridColumns(target)))];
    e.preventDefault();
    next.focus();
  };
  root.addEventListener('keydown', onKey);
  return () => root.removeEventListener('keydown', onKey);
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
