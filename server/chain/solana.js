// @ts-check
// Badges on Solana. Each badge is one Token-2022 mint with the NonTransferable extension (a "soulbound" token: it can
// never be sold or given away) and its name, symbol and metadata link on the mint itself. A player holds one token of
// it at an address the server derives from a secret and the player id: children need no wallet, no key is stored,
// and the server pays every fee. Only the server talks to the chain; the game just links to the explorer.
import { createHmac } from 'node:crypto';
import { Connection, Keypair, PublicKey, SystemProgram, Transaction, sendAndConfirmTransaction } from '@solana/web3.js';
import {
  ExtensionType, LENGTH_SIZE, TOKEN_2022_PROGRAM_ID, TYPE_SIZE, createAssociatedTokenAccountIdempotentInstruction,
  createInitializeMetadataPointerInstruction, createInitializeMintInstruction, createInitializeNonTransferableMintInstruction,
  createMintToInstruction, getAssociatedTokenAddressSync, getMintLen,
} from '@solana/spl-token';
import { createInitializeInstruction, pack } from '@solana/spl-token-metadata';
import { SOLANA_CLUSTER } from '../../shared/src/constants.js';
import { SERVER_CONFIG } from '../config.js';

const B = SERVER_CONFIG.badges;
const SEED_BYTES = 32;
const BADGE_DECIMALS = 0; // a badge is one whole token
const ONE_BADGE = 1;
const COMMITMENT = /** @type {import('@solana/web3.js').Finality} */ (B.confirm); // confirmed | finalized

/** A key from a secret as Solana tools write it: a JSON array of the 64 bytes. */
export const keypairOf = (/** @type {string} */ secret) => Keypair.fromSecretKey(Uint8Array.from(JSON.parse(secret)));

/** The address the server keeps for a player: the same for the same secret and player, never stored. */
export function custodyOf(/** @type {string} */ secret, /** @type {string} */ playerId) {
  const seed = createHmac('sha256', secret).update(playerId).digest().subarray(0, SEED_BYTES);
  return Keypair.fromSeed(seed).publicKey.toBase58();
}

/** A link to an address or a transaction on the explorer of the cluster. */
export const explorerUrl = (/** @type {'address' | 'tx'} */ kind, /** @type {string} */ id) => `${B.explorer}/${kind}/${id}?cluster=${SOLANA_CLUSTER}`;

/**
 * Creates the mint of one badge: non-transferable, no decimals, the payer its only mint authority, the metadata
 * (name, symbol, uri) inside the mint. Returns its address.
 * @param {Connection} connection @param {Keypair} payer @param {{ name: string, symbol: string, uri: string }} meta
 */
export async function createBadgeMint(connection, payer, meta) {
  const mint = Keypair.generate();
  const metadata = { mint: mint.publicKey, updateAuthority: payer.publicKey, name: meta.name, symbol: meta.symbol, uri: meta.uri, additionalMetadata: [] };
  const mintLen = getMintLen([ExtensionType.MetadataPointer, ExtensionType.NonTransferable]);
  const metadataLen = TYPE_SIZE + LENGTH_SIZE + pack(metadata).length;
  const lamports = await connection.getMinimumBalanceForRentExemption(mintLen + metadataLen);
  const P = TOKEN_2022_PROGRAM_ID;
  const tx = new Transaction().add(
    SystemProgram.createAccount({ fromPubkey: payer.publicKey, newAccountPubkey: mint.publicKey, space: mintLen, lamports, programId: P }),
    createInitializeMetadataPointerInstruction(mint.publicKey, payer.publicKey, mint.publicKey, P),
    createInitializeNonTransferableMintInstruction(mint.publicKey, P),
    createInitializeMintInstruction(mint.publicKey, BADGE_DECIMALS, payer.publicKey, null, P),
    createInitializeInstruction({
      programId: P, metadata: mint.publicKey, updateAuthority: payer.publicKey, mint: mint.publicKey, mintAuthority: payer.publicKey,
      name: meta.name, symbol: meta.symbol, uri: meta.uri,
    }),
  );
  await sendAndConfirmTransaction(connection, tx, [payer, mint], { commitment: COMMITMENT });
  return mint.publicKey.toBase58();
}

/**
 * The chain of the badges: `mint(badgeId, owner)` gives `owner` one token of that badge and resolves with the
 * signature of the transaction.
 * @param {{ rpcUrl: string, payer: Keypair, custodySecret: string, mints: Record<string, string> }} options
 */
export function createSolanaChain({ rpcUrl, payer, custodySecret, mints }) {
  const connection = new Connection(rpcUrl, COMMITMENT);
  return {
    enabled: true,
    /** The key that mints every badge: what the verify page checks a mint's authority against. */
    issuer: payer.publicKey.toBase58(),
    rpcUrl,
    /** A transaction as getTransaction answers it (jsonParsed), or null when the cluster does not know it. */
    transaction: (/** @type {string} */ signature) => connection.getParsedTransaction(signature, { maxSupportedTransactionVersion: 0, commitment: COMMITMENT }),
    mintOf: (/** @type {string} */ badgeId) => mints[badgeId] ?? null,
    ownerOf: (/** @type {string} */ playerId) => custodyOf(custodySecret, playerId),
    /** @param {string} badgeId @param {string} owner */
    async mint(badgeId, owner) {
      const mint = new PublicKey(mints[badgeId]);
      const to = new PublicKey(owner);
      const account = getAssociatedTokenAddressSync(mint, to, true, TOKEN_2022_PROGRAM_ID);
      const tx = new Transaction().add(
        createAssociatedTokenAccountIdempotentInstruction(payer.publicKey, account, to, mint, TOKEN_2022_PROGRAM_ID),
        createMintToInstruction(mint, account, payer.publicKey, ONE_BADGE, [], TOKEN_2022_PROGRAM_ID),
      );
      return sendAndConfirmTransaction(connection, tx, [payer], { commitment: COMMITMENT });
    },
  };
}
