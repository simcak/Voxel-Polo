// @ts-check
// Which chain the badges go to: Solana once `npm --prefix server run chain:setup` made the mints and a paying key
// (or SOLANA_PAYER_SECRET is in .env), otherwise none: badges are earned in the game and wait (PENDING).
// SOLANA_SAMPLE=1 picks the sample chain (canned answers) to show the whole flow without a funded key.
// The Solana libraries load only when they are needed, so the rest of the server never waits for them.
import { existsSync, readFileSync } from 'node:fs';
import { SERVER_CONFIG } from '../config.js';
import { fromRoot } from '../lib/paths.js';
import { createSampleChain } from './sample.js';

const B = SERVER_CONFIG.badges;

/** No chain: nothing is minted, every badge stays PENDING. */
export const NO_CHAIN = Object.freeze({
  enabled: false,
  sample: false,
  issuer: null,
  rpcUrl: null,
  mintOf: () => null,
  ownerOf: () => null,
  mint: async () => {
    throw new Error('no chain');
  },
  transaction: async () => null,
});

/** The secret of the paying key: .env, else the file chain:setup wrote. */
export function payerSecret(env) {
  if (env.SOLANA_PAYER_SECRET) return env.SOLANA_PAYER_SECRET;
  const file = fromRoot(B.payerFile);
  return existsSync(file) ? readFileSync(file, 'utf8') : null;
}

/** The mint address of every badge, as chain:setup wrote them ({} before). @returns {Record<string, string>} */
export function readMints() {
  const file = fromRoot(B.mintsFile);
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
}

/** @param {Record<string, string | undefined>} env @param {{ info(msg: string): void, warn(msg: string): void }} log */
export async function chainOf(env, log) {
  if (env.SOLANA_SAMPLE === '1') {
    log.warn('SOLANA_SAMPLE=1: badges are minted on a sample chain with canned answers, not on Solana.');
    return createSampleChain();
  }
  const secret = payerSecret(env);
  const mints = readMints();
  if (!secret || !Object.keys(mints).length) {
    log.info('Badges wait for the chain: run `npm --prefix server run chain:setup` to mint them on Solana devnet.');
    return NO_CHAIN;
  }
  const { createSolanaChain, keypairOf } = await import('./solana.js');
  const payer = keypairOf(secret);
  log.info(`Badges are minted on Solana by ${payer.publicKey.toBase58()}.`);
  // The addresses of the players come from their own secret, or from the payer's: either way the same every run.
  return createSolanaChain({ rpcUrl: env.SOLANA_RPC_URL || B.rpcUrl, payer, custodySecret: env.SOLANA_CUSTODY_SECRET || secret, mints });
}
