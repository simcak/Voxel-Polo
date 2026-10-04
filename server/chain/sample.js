// @ts-check
// The sample chain: made-up answers instead of Solana (SOLANA_SAMPLE=1, the e2e tests), to show the whole flow without
// a funded key. It keeps to what the server minted: each badge has its own sample mint, each player their own address
// and each mint its own transaction (made-up but well-formed ids, the same every run). The answers are those of
// shared/fixtures/solanaSample.json with these ids put in, read from the minted badges in the database, so the verify
// page (which asks this server's sample RPC instead of Solana, and says so) sees every badge a player has.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { SERVER_CONFIG } from '../config.js';
import { fromRoot } from '../lib/paths.js';
import { localize } from '../lib/text.js';

const SAMPLE = 'shared/fixtures/solanaSample.json';
const METHOD_NOT_FOUND = -32601; // JSON-RPC 2.0
const META_LOCALE = 'en'; // the name on a mint, as on Solana
const BASE58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const BYTE = 256;

/** The fixture of the sample chain: one badge's answers, the template of every other. */
export const sampleData = () => JSON.parse(readFileSync(fromRoot(SAMPLE), 'utf8'));

/** Bytes as base58 (Bitcoin alphabet), how Solana writes keys and signatures. @param {Uint8Array} bytes */
function base58(bytes) {
  /** @type {number[]} */
  const digits = []; // base58 digits, least significant first
  for (const byte of bytes) {
    let carry = byte;
    for (let i = 0; i < digits.length; i++) {
      carry += digits[i] * BYTE;
      digits[i] = carry % BASE58.length;
      carry = Math.floor(carry / BASE58.length);
    }
    for (; carry > 0; carry = Math.floor(carry / BASE58.length)) digits.push(carry % BASE58.length);
  }
  const zeros = bytes.findIndex((b) => b !== 0);
  return BASE58[0].repeat(zeros < 0 ? bytes.length : zeros) + digits.reverse().map((d) => BASE58[d]).join('');
}

/** A made-up address (32 bytes) or signature (64 bytes) for `label`: the same every run. */
const address = (/** @type {string} */ label) => base58(createHash('sha256').update(`sample:${label}`).digest());
const signatureOf = (/** @type {string} */ label) => base58(createHash('sha512').update(`sample:${label}`).digest());

/** A fixture answer with its ids replaced: [[from, to], …]. */
const swap = (template, pairs) => JSON.parse(pairs.reduce((json, [from, to]) => json.replaceAll(from, to), JSON.stringify(template)));

export function createSampleChain() {
  const data = sampleData();
  const ata = data.tokenAccounts[0].pubkey;
  let db = null;
  let badges = null;

  const mintOf = (/** @type {string} */ badgeId) => address(`mint:${badgeId}`);
  /** The ids of the fixture's badge replaced by those of `badgeId` held by `owner`. */
  const idsOf = (badgeId, owner, signature) => [
    [data.signature, signature], [ata, address(`ata:${owner}:${badgeId}`)], [data.mint, mintOf(badgeId)], [data.owner, owner],
  ];
  /** Every badge on the sample chain: each one minted, and each copy sent to a claimed wallet. */
  const holdings = () => (db?.prepare("SELECT badge_id, owner, signature, claimed_to, claim_signature FROM badges WHERE status = 'MINTED'").all() ?? [])
    .flatMap((r) => [{ badgeId: r.badge_id, owner: r.owner, signature: r.signature },
      ...(r.claim_signature ? [{ badgeId: r.badge_id, owner: r.claimed_to, signature: r.claim_signature }] : [])]);
  const transactionOf = (signature) => {
    const h = holdings().find((x) => x.signature === signature);
    return h ? swap(data.transaction, idsOf(h.badgeId, h.owner, h.signature)) : null;
  };
  const mintAccount = (mint) => {
    const def = badges?.find((b) => mintOf(b.id) === mint);
    if (!def) return null;
    const account = swap(data.mints[data.mint], [[data.mint, mint]]);
    Object.assign(account.data.parsed.info.extensions.find((e) => e.extension === 'tokenMetadata').state, { name: localize(def.name, META_LOCALE), symbol: def.symbol });
    return account;
  };

  return {
    enabled: true,
    sample: true,
    issuer: data.issuer,
    rpcUrl: `${SERVER_CONFIG.badges.verifyPath}/sample-rpc`,
    /** The server's database and content: what was minted, and the names of the badges. */
    attach(ctx) {
      db = ctx.db;
      badges = ctx.content.badges;
    },
    mintOf,
    ownerOf: (/** @type {string} */ playerId) => address(`owner:${playerId}`),
    mint: async (/** @type {string} */ badgeId, /** @type {string} */ owner) => signatureOf(`tx:${badgeId}:${owner}`),
    transaction: async (/** @type {string} */ signature) => transactionOf(signature),

    /** A JSON-RPC answer to the calls of the verify page. @param {any} body */
    rpc(body) {
      const [first] = body?.params ?? [];
      // getTransaction answers the transaction itself (null when unknown), the other two a { context, value }.
      if (body?.method === 'getTransaction') return { jsonrpc: '2.0', id: body.id, result: transactionOf(first) };
      const value = body?.method === 'getTokenAccountsByOwner'
        ? holdings().filter((h) => h.owner === first).map((h) => swap(data.tokenAccounts[0], idsOf(h.badgeId, h.owner, h.signature)))
        : body?.method === 'getMultipleAccounts' ? first.map(mintAccount) : undefined;
      if (value === undefined) return { jsonrpc: '2.0', id: body?.id ?? null, error: { code: METHOD_NOT_FOUND, message: 'Method not found' } };
      return { jsonrpc: '2.0', id: body.id, result: { context: { slot: data.transaction.slot }, value } };
    },
  };
}
