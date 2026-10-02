// @ts-check
// The items a player owns (InventoryItem). Market offers take their stock from here, crafting turns items into others.
import { AppError } from '../../plugins/errors.js';

export function createInventory(db) {
  const q = {
    list: db.prepare('SELECT item_id, qty FROM inventory WHERE player_id = ? AND qty > 0 ORDER BY item_id'),
    qty: db.prepare('SELECT qty FROM inventory WHERE player_id = ? AND item_id = ?').pluck(),
    add: db.prepare(`INSERT INTO inventory (player_id, item_id, qty) VALUES (?, ?, ?)
      ON CONFLICT(player_id, item_id) DO UPDATE SET qty = qty + excluded.qty`),
    take: db.prepare('UPDATE inventory SET qty = qty - ? WHERE player_id = ? AND item_id = ?'),
  };
  return {
    list: (playerId) => q.list.all(playerId),
    qty: (playerId, itemId) => q.qty.get(playerId, itemId) ?? 0,
    add: (playerId, itemId, qty) => q.add.run(playerId, itemId, qty),
    /** Takes `qty` pieces or throws CONFLICT. */
    take(playerId, itemId, qty) {
      if ((q.qty.get(playerId, itemId) ?? 0) < qty) throw new AppError('CONFLICT', `not enough ${itemId}`);
      q.take.run(qty, playerId, itemId);
    },
  };
}
