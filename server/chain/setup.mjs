// Sets up the badges on Solana devnet, once: a paying key (server/data, unless SOLANA_PAYER_SECRET is in .env), some
// test SOL from the faucet, and one non-transferable Token-2022 mint per badge of the content. Running it again only
// adds what is missing. Usage: `npm --prefix server run chain:setup` (then restart the server).
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Connection, Keypair, LAMPORTS_PER_SOL } from '@solana/web3.js';
import { SERVER_CONFIG } from '../config.js';
import { loadContent } from '../content/loader.js';
import { localize } from '../lib/text.js';
import { fromRoot } from '../lib/paths.js';
import { metaUrl } from '../modules/badges/routes.js';
import { payerSecret, readMints } from './index.js';
import { createBadgeMint, explorerUrl, keypairOf } from './solana.js';

const B = SERVER_CONFIG.badges;
const ENV_FILE = join(dirname(fileURLToPath(import.meta.url)), '..', '.env');
const META_LOCALE = 'en';

if (existsSync(ENV_FILE)) process.loadEnvFile(ENV_FILE);
const env = process.env;

function write(path, data) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, data);
}

let secret = payerSecret(env);
if (!secret) {
  secret = JSON.stringify([...Keypair.generate().secretKey]);
  write(fromRoot(B.payerFile), secret);
  console.log(`A new paying key is in ${B.payerFile} (keep it secret, it is in .gitignore).`);
}
const payer = keypairOf(secret);
const connection = new Connection(env.SOLANA_RPC_URL || B.rpcUrl, B.confirm);
console.log(`Payer ${payer.publicKey.toBase58()}`);

const balance = await connection.getBalance(payer.publicKey);
if (balance < B.setupMinSol * LAMPORTS_PER_SOL) {
  try {
    const sig = await connection.requestAirdrop(payer.publicKey, B.setupAirdropSol * LAMPORTS_PER_SOL);
    await connection.confirmTransaction(sig, B.confirm);
    console.log(`Airdropped ${B.setupAirdropSol} devnet SOL.`);
  } catch (error) {
    console.error(`The devnet faucet refused (${error.message}). Get test SOL for ${payer.publicKey.toBase58()} at https://faucet.solana.com and run this again.`);
    process.exit(1);
  }
}

const mints = readMints();
for (const def of loadContent().badges) {
  if (mints[def.id]) continue;
  mints[def.id] = await createBadgeMint(connection, payer, { name: localize(def.name, META_LOCALE), symbol: def.symbol, uri: metaUrl(env, def.id, 'json') });
  write(fromRoot(B.mintsFile), `${JSON.stringify(mints, null, 2)}\n`);
  console.log(`${def.id}: ${explorerUrl('address', mints[def.id])}`);
}
console.log(`All ${Object.keys(mints).length} badges have their mint (${B.mintsFile}). Restart the server to mint earned badges.`);
