// Panels of the open world (phone, map, shop, dialogue, outcome): the mouse is free, but the shared world does not
// stop: no pause, the rider hovers on the spot.
// A part of Game (core/Game.js adds these members to its prototype).

const PANELS = ['phone', 'map', 'shop', 'dialogue', 'outcome'];

export const panelsPart = {
  get panelOpen() {
    return PANELS.includes(this.ui);
  },

  /** Flying over a city with your rider (the phone, the map and the places of the city work only then). */
  get roaming() {
    return !!this.ctx.player && this.sim.phase === 'roam' && (this.ui === 'playing' || this.panelOpen);
  },

  /** Registers a panel (phone, map, shop, dialogue) by its kind. */
  registerPanel(kind, panel) {
    this.panels[kind] = panel;
  },

  /** Opens a panel while flying over the city: the mouse is freed, nothing pauses. Another open panel closes. */
  openPanel(kind, arg) {
    const panel = this.panels[kind];
    if (!panel || !this.roaming) return false;
    if (this.panelOpen && this.ui !== kind) this.panels[this.ui].close();
    this.ui = kind;
    this.playerControl.interrupt();
    this.input.captureKeys = false;
    this.input.releaseAll();
    this.input.exitLock();
    panel.open(arg);
    return true;
  },

  /** Back to flying from a panel. */
  closePanel() {
    if (!this.panelOpen) return;
    this.panels[this.ui].close();
    this.ui = 'playing';
    document.activeElement?.blur?.();
    this.input.captureKeys = true;
    this.input.requestLock();
  },

  togglePanel(kind) {
    if (this.ui === kind) this.closePanel();
    else this.openPanel(kind);
  },

  /** Closes whatever panel is up without touching the mouse (a match starts, the menu comes back). */
  dropPanel() {
    if (this.panelOpen) this.panels[this.ui].close();
  },
};
