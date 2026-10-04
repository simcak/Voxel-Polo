// @ts-check
// The sample chain: canned answers of shared/fixtures/solanaSample.json instead of Solana (SOLANA_SAMPLE=1, the e2e
// tests). It shows the whole flow without a funded key: every badge is "minted" at once with the same sample
// transaction, and the verify page asks the server's canned RPC instead of Solana and says so.
import { readFileSync } from 'node:fs';
import { SERVER_CONFIG } from '../config.js';
import { fromRoot } from '../lib/paths.js';

const SAMPLE = 'shared/fixtures/solanaSample.json';
const METHOD_NOT_FOUND = -32601; // JSON-RPC 2.0

/** The fixture of the sample chain. */
export const sampleData = () => JSON.parse(readFileSync(fromRoot(SAMPLE), 'utf8'));

export function createSampleChain() {
  const data = sampleData();
  return {
    enabled: true,
    sample: true,
    issuer: data.issuer,
    rpcUrl: `${SERVER_CONFIG.badges.verifyPath}/sample-rpc`,
    mintOf: () => data.mint,
    ownerOf: () => data.owner,
    mint: async () => data.signature,
    transaction: async (/** @type {string} */ signature) => (signature === data.signature ? data.transaction : null),
  };
}

/** A JSON-RPC answer of the sample chain to the calls of the verify page. @param {any} body */
export function sampleRpc(body) {
  const data = sampleData();
  const [first] = body?.params ?? [];
  const value = body?.method === 'getTokenAccountsByOwner' ? (first === data.owner ? data.tokenAccounts : [])
    : body?.method === 'getMultipleAccounts' ? first.map((m) => data.mints[m] ?? null)
      : undefined;
  // getTransaction answers the transaction itself (null when unknown), the other two a { context, value }.
  if (body?.method === 'getTransaction') return { jsonrpc: '2.0', id: body.id, result: first === data.signature ? data.transaction : null };
  if (value === undefined) return { jsonrpc: '2.0', id: body?.id ?? null, error: { code: METHOD_NOT_FOUND, message: 'Method not found' } };
  return { jsonrpc: '2.0', id: body.id, result: { context: { slot: data.transaction.slot }, value } };
}
