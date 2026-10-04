// The world of the page: taking off into the city (shared when signed in, alone offline), the language, the places,
// toasts of the online part.
// A part of Game (core/Game.js adds these members to its prototype).

import { CONFIG } from '../../config.js';
import { fmt, formatSeconds } from '../format.js';
import { saveSettings } from '../settings.js';
import { flightLimits } from '../../rules/restrictions.js';
import { refreshCountdowns } from '../../ui/money.js';

export const worldPart = {
  /**
   * Takes off over the city: the shared world when signed in (the phone, shops, other players, the arena's matches),
   * the city alone offline (its arena offers practice). With a server but nobody signed in, the login comes first.
   */
  startWorld() {
    const status = this.online.status;
    if (status === 'login' || status === 'connecting') {
      this.menus.focusLogin?.();
      return;
    }
    if (!CONFIG.arenas[this.settings.arena]?.roam) this.settings.arena = CONFIG.world.defaultArena;
    if (this.welcome.open) this.welcome.done();
    this.shared = status === 'online';
    this.startRoam();
  },

  /**
   * Signed in. A new language needs the page again (every text of the page and the city is built in it): the
   * world starts by itself after the reload.
   */
  afterLogin(locale) {
    this.settings.welcomed = true;
    if (locale !== this.settings.locale) {
      this.settings.locale = locale;
      saveSettings(this.settings);
      try {
        sessionStorage.setItem(CONFIG.server.autostartKey, 'world');
      } catch {
        // without storage the player takes off from the menu
      }
      location.reload();
      return;
    }
    saveSettings(this.settings);
    this.startWorld();
  },

  /**
   * A new language from the pause menu: the server learns it (PATCH /me, texts of content come in it), then the page
   * loads again in it; from the shared world it takes off again by itself. When the server cannot take it, nothing
   * changes (the error is shown).
   */
  async switchLocale(locale) {
    if (locale === this.settings.locale) return;
    if (this.online.status === 'online' && !(await this.online.attempt(this.online.api.patchMe({ locale })))) return;
    this.settings.locale = locale;
    saveSettings(this.settings);
    try {
      if (this.shared) sessionStorage.setItem(CONFIG.server.autostartKey, 'world');
    } catch {
      // without storage the player takes off from the menu
    }
    location.reload();
  },

  /** After a reload for a new language: straight back into the world. */
  autostart() {
    let flag;
    try {
      flag = sessionStorage.getItem(CONFIG.server.autostartKey);
      sessionStorage.removeItem(CONFIG.server.autostartKey);
    } catch {
      return;
    }
    if (flag === 'world') this.startWorld();
  },

  /**
   * The world around the player: other players (also while a match of the arena is on), and while riding around the
   * places, the one to enter, the rings, the map, the restrictions and the arena's panel.
   */
  updateWorld(dt) {
    const { ctx } = this;
    const p = ctx.player;
    const world = this.online.stores.world.get();
    const here = this.shared && !!ctx.pitch.region && world.worldId === ctx.pitch.arena && this.ui !== 'menu';
    const roaming = here && this.sim === this.localSim && this.sim.phase === 'roam';
    const time = performance.now() / 1000;
    this.worldPlayers.update(dt, time, here);
    this.pois.set(roaming ? world.pois : [], roaming ? world.auctions : [], roaming ? ctx.pitch.region : null, ctx.pitch.arena);
    this.pois.update(time, ctx.camera, roaming);
    this.rings.set(roaming ? world.challenges : []);
    this.challenges.update(dt, roaming && (this.ui === 'playing' || this.panelOpen));
    const run = this.challenges.status();
    this.rings.update(time, run && { challengeId: this.challenges.run.challengeId, next: run.rings }, roaming);
    this.hud.challenge(run && {
      label: run.label, countdown: run.countdown,
      time: fmt(CONFIG.ui.challenge.time, { time: formatSeconds(run.clock, CONFIG.locale.current), limit: formatSeconds(run.limit, CONFIG.locale.current) }),
      rings: fmt(CONFIG.ui.challenge.rings, { n: run.rings, of: run.of }),
    });
    if (p) p.limits = roaming ? flightLimits(this.online.restrictions) : null; // the arena's matches ignore them
    // Any speed: the prompt says to slow down. In the arena Enter is the arena's (its panel).
    this.place = roaming && p && this.ui === 'playing' && !this.atArena ? this.pois.nearest(p.pos, 0) : null;
    this.hud.prompt(this.place, !!this.place && !this.placeReachable());
    if (this.ui === 'map') this.fullMap.update(time);
    if (this.ui === 'phone') this.phone.update();
    if (this.ui === 'shop') refreshCountdowns(this.placePanel.node);
    this.hud.phoneShown(this.roaming && this.online.status === 'online');
    this.updateArena();
  },

  /** Messages, notifications and errors of the online part as toasts; a toast opens what it is about. */
  bindOnline() {
    const { events } = this;
    const open = (app, data) => () => (this.roaming ? this.openPanel('phone', { app, data }) : null);
    events.on('online:message', ({ message }) => this.toasts.show({ kind: 'INFO', title: message.sender, body: message.subject }, open('inbox', { messageId: message.id })));
    events.on('online:notification', ({ notification }) => {
      const target = { TAX: open('wallet', { tab: 'taxes' }), AUCTION: open('market', { tab: 'auctions' }), REWARD: open('wallet'), BADGE: open('badges') }[notification.kind] ?? null;
      this.toasts.show(notification, target);
    });
    events.on('world:interact', ({ poi }) => this.interact(poi));
    events.on('online:matchPrize', (prize) => this.onMatchPrize(prize));
    events.on('online:error', ({ error }) => this.toasts.show({ kind: 'WARNING', title: CONFIG.ui.errors[error.code] ?? CONFIG.ui.errors.INTERNAL }));
    this.online.stores.inbox.on(() => this.hud.phoneBadge(this.phoneBadge()));
    this.online.stores.player.on(() => this.hud.phoneBadge(this.phoneBadge()));
  },

  /** Entering a place of the city: a person to talk to, a puzzle, a shop, a bank, an auction, a challenge. */
  interact(poi) {
    const world = this.online.stores.world.get();
    if (poi.kind === 'NPC') this.openPanel('dialogue', { npcId: poi.refId, title: poi.label });
    else if (poi.kind === 'LOGIC') {
      const challenge = world.challenges.find((c) => c.id === poi.refId);
      if (challenge?.npcId) this.openPanel('dialogue', { npcId: challenge.npcId, title: poi.label }); // today's puzzle
    } else if (['SHOP', 'CRAFTING', 'BANK', 'AUCTION', 'QUEST'].includes(poi.kind)) this.openPanel('shop', { poi });
    else this.events.emit(`world:enter:${poi.kind.toLowerCase()}`, { poi });
  },

  /** New things in the phone (unresolved messages, unpaid taxes), shown on its HUD icon. */
  phoneBadge() {
    if (this.online.status !== 'online') return 0;
    return this.online.stores.inbox.get().messages.filter((m) => !m.resolved).length + (this.online.restrictions.length ? 1 : 0);
  },

  /** Slow enough to go into the place in front of you. */
  placeReachable() {
    return !!this.place && this.ctx.player.vel.length() <= CONFIG.poi.interact.maxSpeed;
  },

  /** Enter: into the place in front of you (a shop, a person, a bank, a challenge…). */
  enterPlace() {
    if (this.ui !== 'playing' || !this.placeReachable()) return;
    this.events.emit('world:interact', { poi: this.place });
  },
};
