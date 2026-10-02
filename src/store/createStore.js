/**
 * A small piece of state without a framework. `set(patch)` merges, `replace(value)` swaps it; every change is announced
 * on the game's event bus (core/events.js) as `store:<name>` with the new state, and `on(fn)` listens to it.
 */
export function createStore(name, initial, events) {
  let state = initial;
  const changed = () => {
    events.emit(`store:${name}`, state);
    return state;
  };
  return {
    name,
    get: () => state,
    set(patch) {
      state = { ...state, ...patch };
      return changed();
    },
    replace(value) {
      state = value;
      return changed();
    },
    on: (fn) => events.on(`store:${name}`, fn),
  };
}
