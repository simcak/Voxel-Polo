// @ts-check
import { SERVER_CONFIG } from '../../config.js';
import { toTransaction } from '../../economy/ledger.js';

export function createWalletRepository(db, texts) {
  const newest = db.prepare('SELECT * FROM transactions WHERE player_id = ? ORDER BY created_at DESC, rowid DESC LIMIT ?');
  return {
    /** The newest lines, worded in the reader's language. */
    transactions: (player) => newest.all(player.id, SERVER_CONFIG.ledger.transactionsPage).map((row) => toTransaction(row, texts, player.locale)),
  };
}
