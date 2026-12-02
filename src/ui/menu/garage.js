// The garage page of the menu: the skin of your scooter and its parts (engine, body, wings), what they do to its stats,
// and the scooter itself, turning. Everything is yours from the start; the choice is saved in this browser and goes
// with you into LAN and ONLINE matches.
// A part of Menus (ui/Menus.js adds these members to its prototype).

import { CONFIG } from '../../config.js';
import { pipsOf } from '../../rules/gear.js';
import { SKIN_IDS, skinOf } from '../../rules/kits.js';
import { ScooterPreview } from '../../render/ScooterPreview.js';
import { el, fmt } from '../text.js';

const GA = CONFIG.garage;

/** "+2 Speed · −1 Boost": what a part changes (a real minus sign). */
const pipsText = (pips) => Object.entries(pips).map(([stat, n]) => `${n > 0 ? '+' : '−'}${Math.abs(n)} ${CONFIG.ui.garage.stats[stat]}`).join(' · ');

export const garagePart = {
  buildGarage() {
    const $ = this.$;
    const s = this.settings;
    this.preview = new ScooterPreview($('[data-garage-preview]'));
    const skinBox = $('[data-skin-choices]');
    this.choices(skinBox, SKIN_IDS.map((id) => ({ id, cls: 'choice--skin', html: '' })), (id) => s.skinId === id, (id) => {
      s.skinId = id;
      this.gearChanged();
    });
    this.skinButtons = [...skinBox.children];
    const slots = $('[data-garage-slots]');
    for (const slot of GA.slots) {
      const box = el('div', { class: 'choices choices--role' });
      slots.append(el('fieldset', { class: 'group' }, el('legend', {}, CONFIG.ui.garage.slots[slot]), box));
      const items = Object.entries(GA.parts[slot]).map(([id, part]) => ({
        id,
        cls: 'choice--part',
        html: `<span class="choice__text"><strong>${part.name}</strong><small>${part.about}</small><small class="part__pips">${pipsText(part.pips)}</small></span>`,
      }));
      this.choices(box, items, (id) => s.gear[slot] === id, (id) => {
        s.gear[slot] = id;
        this.gearChanged();
      });
    }
  },

  /** The garage opened: the skins in today's team colours, the stats, the turning scooter. */
  openGarage() {
    const team = CONFIG.teams[this.settings.team];
    SKIN_IDS.forEach((id, i) => {
      const kit = skinOf(id) ?? team;
      this.skinButtons[i].innerHTML = `<span class="crest" style="--team:${kit.color}"></span><span>${skinOf(id)?.name ?? CONFIG.ui.garage.teamSkin}</span>`;
    });
    this.gearChanged(false);
  },

  closeGarage() {
    this.preview.stop();
  },

  /** A skin or a part was picked: saved, the server hears it (`tell`), the stats and the scooter change. */
  gearChanged(tell = true) {
    const s = this.settings;
    if (tell) this.game.profileChanged();
    const pips = pipsOf(s.gear);
    const cells = 2 * GA.maxPips + 1;
    this.$('[data-garage-stats]').replaceChildren(...GA.stats.map((stat) => {
      const bar = el('span', { class: 'stat__bar', role: 'img', 'aria-label': fmt(CONFIG.ui.garage.statValue, { n: pips[stat] }) });
      for (let i = 0; i < cells; i++) {
        const offset = i - GA.maxPips; // -max … +max, the middle one is stock
        const on = offset === 0 || (pips[stat] > 0 && offset > 0 && offset <= pips[stat]) || (pips[stat] < 0 && offset < 0 && offset >= pips[stat]);
        bar.append(el('i', { class: on ? (offset > 0 ? 'is-up' : offset < 0 ? 'is-down' : 'is-on') : '' }));
      }
      return el('tr', {}, el('th', {}, CONFIG.ui.garage.stats[stat]), el('td', {}, bar));
    }));
    this.preview.show({ team: s.team, role: s.role, skin: skinOf(s.skinId), loadout: s.gear });
  },
};
