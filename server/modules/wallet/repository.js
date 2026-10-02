// @ts-check
import { SERVER_CONFIG } from '../../config.js';
import { toTransaction } from '../../economy/ledger.js';

export function createWalletRepository(db) {
  const newest = db.prepare('SELECT * FROM transactions WHERE player_id = ? ORDER BY created_at DESC, rowid DESC LIMIT ?');
  return {
    transactions: (playerId) => newest.all(playerId, SERVER_CONFIG.ledger.transactionsPage).map(toTransaction),
  };
}
