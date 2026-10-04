// @ts-check
// Reading badges and their transactions from Solana's JSON-RPC answers (encoding jsonParsed). Pure functions without
// dependencies: the verify page runs them in the browser against Solana itself (an address: its genuine badges only;
// a transaction id: the one badge it minted), the server and the mocks explain a badge's transaction with them.
import { SOLANA_TOKEN_PROGRAM } from './constants.js';

/** @typedef {import('./types.js').BadgeTransaction} BadgeTransaction */

/** Programs a badge transaction uses, by their (fixed, well-known) ids. @type {Readonly<Record<string, 'SYSTEM' | 'ATA' | 'TOKEN_2022'>>} */
const PROGRAMS = Object.freeze({
  '11111111111111111111111111111111': 'SYSTEM',
  ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL: 'ATA',
  [SOLANA_TOKEN_PROGRAM]: 'TOKEN_2022',
});

/** Why a token is not a genuine badge: no such mint · minted by someone else · it can be passed on · not held. */
export const NOT_GENUINE = Object.freeze(['NO_MINT', 'OTHER_ISSUER', 'TRANSFERABLE', 'NOT_HELD']);

const rpc = (/** @type {string} */ method, /** @type {unknown[]} */ params) => ({ jsonrpc: '2.0', id: method, method, params });

/** The Token-2022 accounts of an owner. */
export const tokenAccountsRequest = (/** @type {string} */ owner) =>
  rpc('getTokenAccountsByOwner', [owner, { programId: SOLANA_TOKEN_PROGRAM }, { encoding: 'jsonParsed' }]);

/** The mints of those accounts, in the order of `mints`. */
export const mintsRequest = (/** @type {string[]} */ mints) => rpc('getMultipleAccounts', [mints, { encoding: 'jsonParsed' }]);

/** One transaction by its signature (its id). */
export const transactionRequest = (/** @type {string} */ signature) =>
  rpc('getTransaction', [signature, { encoding: 'jsonParsed', maxSupportedTransactionVersion: 0 }]);

/**
 * What a transaction minted, and to whom: the mint and the wallet whose token account it created (getTransaction →
 * result), or null when it minted nothing to anybody.
 * @param {any} tx @returns {{ owner: string, mint: string } | null}
 */
export function mintedBadge(tx) {
  const created = (tx?.transaction?.message?.instructions ?? []).find((/** @type {any} */ ix) => ix.parsed?.type === 'createIdempotent');
  return created ? { owner: created.parsed.info.wallet, mint: created.parsed.info.mint } : null;
}

/** The mints an owner holds (getTokenAccountsByOwner → result.value), each once. @param {any[]} accounts */
export const mintsOf = (accounts) => [...new Set(accounts.map((a) => a.account.data.parsed.info.mint))];

/** @param {any} info @param {string} name @returns {any} */
const extension = (info, name) => info?.extensions?.find((/** @type {any} */ e) => e.extension === name);

/**
 * Which tokens of an owner are genuine badges of `issuer`: minted by it, non-transferable, held.
 * @param {any[]} accounts getTokenAccountsByOwner → result.value
 * @param {any[]} mintAccounts getMultipleAccounts(mintsOf(accounts)) → result.value
 * @param {string} issuer
 * @returns {{ mint: string, name: string, symbol: string, genuine: boolean, reason?: string }[]}
 */
export function verifiedBadges(accounts, mintAccounts, issuer) {
  const held = new Map();
  for (const a of accounts) {
    const info = a.account.data.parsed.info;
    held.set(info.mint, (held.get(info.mint) ?? 0) + Number(info.tokenAmount.amount));
  }
  return mintsOf(accounts).map((mint, i) => {
    const info = mintAccounts[i]?.data?.parsed?.info;
    const meta = extension(info, 'tokenMetadata')?.state;
    const reason = !info ? 'NO_MINT'
      : info.mintAuthority !== issuer ? 'OTHER_ISSUER'
        : !extension(info, 'nonTransferable') ? 'TRANSFERABLE'
          : !(held.get(mint) > 0) ? 'NOT_HELD' : null;
    const out = { mint, name: meta?.name ?? '', symbol: meta?.symbol ?? '', genuine: !reason };
    return reason ? { ...out, reason } : out;
  });
}

/**
 * A badge's transaction (getTransaction → result, jsonParsed) as a story for a child: who paid, how much, when, and
 * what each step did.
 * @param {any} tx @param {{ owner: string, mint: string }} badge @returns {BadgeTransaction}
 */
export function summarizeTransaction(tx, { owner, mint }) {
  const message = tx.transaction.message;
  const key = (/** @type {any} */ k) => String(k.pubkey ?? k);
  return {
    signature: tx.transaction.signatures[0],
    slot: tx.slot,
    blockTime: tx.blockTime ?? null,
    feeLamports: tx.meta.fee,
    feePayer: key(message.accountKeys[0]),
    owner,
    mint,
    steps: message.instructions.map((/** @type {any} */ ix) => ({ program: PROGRAMS[String(ix.programId)] ?? 'OTHER', action: ix.parsed?.type ?? 'unknown' })),
  };
}
