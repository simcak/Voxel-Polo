// The SOLO page of the menu: your team, the rival, your role, the bots, the arena, the pitch; Play. The LAN host sets
// the lobby's match with the same choices, the ONLINE page picks its arena and role with them.
// A part of Menus (ui/Menus.js adds these members to its prototype).

import { CONFIG } from '../../config.js';
import { saveSettings } from '../../core/settings.js';
import { TEAM_IDS } from '../../world/Pitch.js';
import { pixelIcon } from '../icons.js';
import { teamName } from '../text.js';

export const soloPart = {
  buildSolo() {
    const $ = this.$;
    const s = this.settings;
    const teamItems = TEAM_IDS.map((id) => ({
      id,
      cls: 'choice--team',
      html: () => `<span class="crest" style="--team:${CONFIG.teams[id].color}">${pixelIcon(CONFIG.teams[id].crest, 20)}</span><span>${teamName(id)}</span>`,
    }));
    this.choices($('[data-team-choices]'), teamItems, (id) => s.team === id, (id) => {
      if (s.rival === id) s.rival = s.team; // swap
      s.team = id;
      this.refreshChoices();
      this.matchChanged(true);
    });
    this.choices($('[data-rival-choices]'), teamItems, (id) => s.rival === id, (id) => {
      s.rival = id;
      this.matchChanged(true);
    }, (id) => id === s.team);
    this.choices($('[data-role-choices]'), this.roleItems(), (id) => s.role === id, (id) => {
      s.role = id;
      this.matchChanged(false);
    });
    this.choices($('[data-level-choices]'), this.levelItems(), (id) => s.difficulty === id, (id) => {
      s.difficulty = id;
      this.matchChanged(false);
    });
    this.choices($('[data-arena-choices]'), this.arenaItems(), (id) => s.arena === id, (id) => {
      s.arena = id;
      this.matchChanged(true);
    });
    this.choices($('[data-size-choices]'), this.sizeItems(), (id) => s.pitchSize === id, (id) => {
      s.pitchSize = id;
      this.matchChanged(true);
    });
    this.choices($('[data-daytime-choices]'), Object.entries(CONFIG.daylight.modes).map(([id, m]) => ({ id, cls: 'choice--level', html: () => `<span>${m.name}</span>` })),
      (id) => s.daytime === id, (id) => {
        s.daytime = id;
        this.matchChanged(false);
      });
    $('[data-play]').addEventListener('click', () => this.game.startSolo());
  },

  /**
   * A choice of the match changed: saved; behind the menu the new colours, arena or size (`behind`); the LAN host's
   * lobby takes it; an ONLINE line-up of another arena or role is looked for again.
   */
  matchChanged(behind) {
    saveSettings(this.settings);
    if (behind && this.game.ui === 'menu') this.game.startDemo();
    if (this.mode === 'lan') this.game.lanOptionsChanged();
    if (this.mode === 'online') {
      if (this.game.wantQuick) this.game.quickJoin();
      this.renderOnline();
    }
  },

  roleItems() {
    return Object.entries(CONFIG.roles).map(([id, role]) => ({
      id,
      cls: 'choice--role',
      html: () => `${pixelIcon(role.icon, 32)}<span class="choice__text"><strong>${role.name}</strong><small>${role.blurb}</small></span>`,
    }));
  },

  levelItems() {
    return Object.entries(CONFIG.ai.levels).map(([id, level]) => ({ id, cls: 'choice--level', html: () => `<span>${level.name ?? id}</span>` }));
  },

  arenaItems() {
    return Object.entries(CONFIG.arenas).map(([id, arena]) => ({ id, cls: 'choice--level', html: () => `<span>${arena.name}</span>` }));
  },

  sizeItems() {
    return CONFIG.pitch.sizes.map((size) => ({ id: size.id, cls: 'choice--level', html: () => `<span>${size.name}</span>` }));
  },
};
