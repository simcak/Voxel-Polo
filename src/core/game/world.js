// The online world of the page: taking off into the shared city, the language, the places, toasts of the online part.
// A part of Game (core/Game.js adds these members to its prototype).

import { CONFIG } from '../../config.js';
import { fmt, formatSeconds } from '../format.js';
import { saveSettings } from '../settings.js';
import { flightLimits } from '../../rules/restrictions.js';
import { refreshCountdowns } from '../../ui/money.js';

export const worldPart = {
  /** Takes off over the city of the shared world (signed in only): its square, then the phone, shops and the arena. */
  startWorld() {
    if (this.online.status !== 'online') return;
    if (!CONFIG.arenas[this.settings.arena]?.roam) this.settings.arena = CONFIG.world.defaultArena;
    this.welcome.open && this.welcome.done();
    this.mode = 'online';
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
      if (this.mode === 'online') sessionStorage.setItem(CONFIG.server.autostartKey, 'world');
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

  /** The open world around the player: other players, the places, the one to enter, the map and the restrictions. */
  updateWorld(dt) {
    const { ctx } = this;
    const p = ctx.player;
    const shared = this.mode === 'online' && this.sim === this.localSim && this.sim.phase === 'roam' && !!ctx.pitch.region;
    const world = this.online.stores.world.get();
    const here = shared && world.worldId === ctx.pitch.arena;
    const time = performance.now() / 1000;
    this.worldPlayers.update(dt, time, here);
    this.pois.set(here ? world.pois : [], here ? world.auctions : [], here ? ctx.pitch.region : null, ctx.pitch.arena);
    this.pois.update(time, ctx.camera, here);
    this.rings.set(here ? world.challenges : []);
    this.challenges.update(dt, here && (this.ui === 'playing' || this.panelOpen));
    const run = this.challenges.status();
    this.rings.update(time, run && { challengeId: this.challenges.run.challengeId, next: run.rings }, here);
    this.hud.challenge(run && {
      label: run.label, countdown: run.countdown,
      time: fmt(CONFIG.ui.challenge.time, { time: formatSeconds(run.clock, CONFIG.locale.current), limit: formatSeconds(run.limit, CONFIG.locale.current) }),
      rings: fmt(CONFIG.ui.challenge.rings, { n: run.rings, of: run.of }),
    });
    if (p) p.limits = shared ? flightLimits(this.online.restrictions) : null; // the arena ignores them
    this.place = here && p && this.ui === 'playing' ? this.pois.nearest(p.pos, 0) : null; // any speed: the prompt says to slow down
    this.hud.prompt(this.place, !!this.place && !this.placeReachable());
    if (this.ui === 'map') this.fullMap.update(time);
    if (this.ui === 'phone') this.phone.update();
    if (this.ui === 'shop') refreshCountdowns(this.placePanel.node);
    this.hud.phoneShown(this.roaming && this.online.status === 'online');
  },

  /** Messages, notifications and errors of the online part as toasts; a toast opens what it is about. */
  bindOnline() {
    const { events } = this;
    const open = (app, data) => () => (this.roaming ? this.openPanel('phone', { app, data }) : null);
    events.on('online:message', ({ message }) => this.toasts.show({ kind: 'INFO', title: message.sender, body: message.subject }, open('inbox', { messageId: message.id })));
    events.on('online:notification', ({ notification }) => {
      const target = { TAX: open('wallet', { tab: 'taxes' }), AUCTION: open('market', { tab: 'auctions' }), REWARD: open('wallet') }[notification.kind] ?? null;
      this.toasts.show(notification, target);
    });
    events.on('world:interact', ({ poi }) => this.interact(poi));
    events.on('online:matchFound', (found) => this.onMatchFound(found));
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
