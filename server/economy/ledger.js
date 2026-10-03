// @ts-check
// The ledger: the ONLY place where coins change. Every change is a Transaction with a reason code and an explanation,
// written in one database transaction with the balance. The balance never goes below zero unless the reason code
// is allowed to (config.ledger.allowNegative). After the commit the player gets wallet:updated.
import { REASON_CODES, TRANSACTION_TYPES } from '../../shared/src/constants.js';
import { EVENTS } from '../../shared/src/events.js';
import { SERVER_CONFIG } from '../config.js';
import { AppError } from '../plugins/errors.js';
import { newId } from '../lib/ids.js';
import { fill, localize } from '../lib/text.js';

/** @typedef {import('../../shared/src/types.js').Transaction} Transaction */
/**
 * A text of the ledger: its template (a key of `texts.transactions`, or a localized content text { cs, en }) and its
 * placeholder values (plain or localized), worded in `text` for the language it was written in.
 * @typedef {{ template: string | Record<string, string>, values: Record<string, any>, text: string }} LedgerText
 */
/**
 * @typedef {{ amount: number, reasonCode: string, description: string | LedgerText, type?: string,
 *   grossAmount?: number, taxAmount?: number, netAmount?: number }} LedgerEntry
 */

/** The kind of transaction each reason code is. */
export const REASON_TYPES = Object.freeze({
  STARTING_BALANCE: 'REWARD',
  MATCH_PRIZE: 'INCOME',
  QUEST_REWARD: 'REWARD',
  CHALLENGE_REWARD: 'REWARD',
  DECISION_REWARD: 'REWARD',
  DECISION_PENALTY: 'PENALTY',
  SCAM_LOSS: 'PENALTY',
  SCAM_REPORTED: 'REWARD',
  PURCHASE: 'PURCHASE',
  SALE: 'INCOME',
  VAT: 'TAX',
  INCOME_TAX: 'TAX',
  TAX_PAYMENT: 'TAX',
  LATE_FEE: 'PENALTY',
  MARKET_FEE: 'FEE',
  RENT: 'FEE',
  AUCTION_BID: 'PURCHASE',
  AUCTION_REFUND: 'PURCHASE',   // the held bid given back
  AUCTION_WON: 'PURCHASE',
  BUSINESS_FEES: 'FEE',
  BUSINESS_REVENUE: 'INCOME',
  CRAFTING: 'PURCHASE',
  LOAN_DISBURSED: 'LOAN',
  LOAN_REPAYMENT: 'LOAN',
  LOAN_FEE: 'FEE',
  CRYPTO_BUY: 'INVESTMENT',
  CRYPTO_SELL: 'INVESTMENT',
  CRYPTO_FEE: 'FEE',
});

const ALLOW_NEGATIVE = new Set(SERVER_CONFIG.ledger.allowNegative);

/** A ledger text in `locale`: `template` is a key of texts.transactions or a localized text; values may be localized. */
export function wordText(texts, template, locale, values = {}) {
  const text = typeof template === 'string' ? texts.transactions[template] : template;
  return fill(localize(text, locale), Object.fromEntries(Object.entries(values).map(([k, v]) => [k, localize(v, locale)])));
}

/**
 * A transaction row as the shared type (optional amounts only when set), worded in the reader's `locale`; a line
 * written before the text keys keeps its text.
 */
export function toTransaction(row, texts, locale) {
  const description = row.text_template ? wordText(texts, JSON.parse(row.text_template), locale, JSON.parse(row.text_values)) : row.description;
  /** @type {Transaction} */
  const tx = { id: row.id, amount: row.amount, type: row.type, reasonCode: row.reason_code, description, createdAt: row.created_at };
  if (row.gross_amount !== null) tx.grossAmount = row.gross_amount;
  if (row.tax_amount !== null) tx.taxAmount = row.tax_amount;
  if (row.net_amount !== null) tx.netAmount = row.net_amount;
  return tx;
}

export function createLedger({ db, clock, players, notify, texts }) {
  const q = {
    insert: db.prepare(`INSERT INTO transactions (id, player_id, amount, type, reason_code, gross_amount, tax_amount,
      net_amount, description, text_template, text_values, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`),
    coins: db.prepare('SELECT coins FROM players WHERE id = ?').pluck(),
    add: db.prepare('UPDATE players SET coins = coins + ? WHERE id = ?'),
    byId: db.prepare('SELECT * FROM transactions WHERE id = ?'),
  };
  const dirty = new Set();

  /** Sends wallet:updated once the current (outer) database transaction is over. */
  function walletChanged(playerId) {
    if (dirty.has(playerId)) return;
    dirty.add(playerId);
    queueMicrotask(() => {
      dirty.delete(playerId);
      const row = players.get(playerId);
      if (row) notify(playerId, EVENTS.WALLET_UPDATED, { wallet: players.toWallet(row) });
    });
  }

  /** @param {string} playerId @param {LedgerEntry} e */
  function write(playerId, e) {
    if (!REASON_CODES.includes(e.reasonCode)) throw new Error(`Unknown reason code ${e.reasonCode}`);
    const type = e.type ?? REASON_TYPES[e.reasonCode];
    if (!TRANSACTION_TYPES.includes(type)) throw new Error(`Unknown transaction type ${type}`);
    if (!Number.isInteger(e.amount)) throw new Error(`Coins are whole numbers, got ${e.amount}`);
    const coins = q.coins.get(playerId);
    if (coins === undefined) throw new AppError('NOT_FOUND', `player ${playerId}`);
    if (e.amount < 0 && coins + e.amount < 0 && !ALLOW_NEGATIVE.has(e.reasonCode)) throw new AppError('INSUFFICIENT_FUNDS');
    const id = newId('tx');
    const d = typeof e.description === 'string' ? null : e.description;
    q.insert.run(id, playerId, e.amount, type, e.reasonCode, e.grossAmount ?? null, e.taxAmount ?? null, e.netAmount ?? null,
      d ? d.text : e.description, d && JSON.stringify(d.template), d && JSON.stringify(d.values), clock.iso());
    q.add.run(e.amount, playerId);
    walletChanged(playerId);
    return toTransaction(q.byId.get(id), texts, players.get(playerId).locale);
  }

  const applyMany = db.transaction((/** @type {({ playerId: string } & LedgerEntry)[]} */ entries) =>
    entries.map(({ playerId, ...e }) => write(playerId, e)));

  return {
    /** One change of coins. @returns {Transaction} */
    apply: (playerId, entry) => applyMany([{ playerId, ...entry }])[0],
    /** Several changes that happen together or not at all (a purchase: price, VAT and fee). */
    applyMany,
  };
}
