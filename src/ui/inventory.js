import { CONFIG } from '../config.js';
import { skinAllowed } from '../rules/restrictions.js';
import { icon } from './money.js';
import { el } from './text.js';

const KIND_ICON = { SCOOTER: 'phone', PART: 'crafting', SKIN: 'star', CLOTHING: 'npc' };

/** The player's inventory; skins can be put on (their colours show on the scooter, in the city and in matches). */
export function inventoryList(game, items, after) {
  const T = CONFIG.ui.market;
  const online = game.online;
  const profile = online.profile;
  const allowed = skinAllowed(online.restrictions);
  if (!items.length) return el('p', {}, T.noItems);
  const equip = async (itemId) => {
    const player = await online.attempt(online.api.equip({ itemId }));
    if (player) {
      online.setProfile(player);
      after?.();
    }
  };
  const rows = items.map(({ item, qty }) => {
    const row = el('li', { class: 'inv__row' }, icon(KIND_ICON[item.kind] ?? 'star', 20), el('span', { class: 'inv__name' }, item.name), el('span', { class: 'chip-label' }, `× ${qty}`));
    if (item.kind === 'SKIN') {
      // CONTRACT-REQUEST: docs/contract-requests/frontend-skin-items.md (ItemRef.skinId)
      const on = !!item.skinId && item.skinId === profile?.skinId;
      const b = el('button', { type: 'button', class: 'ubtn ubtn--small' }, on ? T.unequip : T.equip);
      b.addEventListener('click', () => equip(on ? null : item.itemId));
      row.append(on ? el('small', {}, T.equipped) : null, b);
    }
    return row;
  });
  return el('div', {}, allowed ? null : el('p', { class: 'note note--warning' }, T.skinBlocked), el('ul', { class: 'inv' }, ...rows));
}
