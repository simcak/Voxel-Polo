// SKYHOOP server: serves the game to every computer on the local network (or the internet), runs the shared open world
// with its economy and referees the matches of the arenas of its cities. Start it with `npm run lan` from the repository root,
// then open the printed address in a browser on each computer. Logic lives in the modules (app.js and below).
import { existsSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { networkInterfaces } from 'node:os';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { SERVER_CONFIG } from './config.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const ENV_FILE = join(HERE, '.env');

if (!existsSync(join(HERE, 'node_modules')) && SERVER_CONFIG.server.autoInstall) {
  console.log('Installing the server packages once (npm ci in server/)…');
  execSync('npm ci --omit=dev', { cwd: HERE, stdio: 'inherit' });
}
if (existsSync(ENV_FILE)) process.loadEnvFile(ENV_FILE);

const { createServer, ROOT } = await import('./app.js');

if (!existsSync(join(ROOT, SERVER_CONFIG.server.page))) {
  console.error('dist/skyhoop.html is missing: run `npm run build` first (or use `npm run lan`).');
  process.exit(1);
}

const server = await createServer({ jobs: true });
const { port } = /** @type {import('node:net').AddressInfo} */ (await server.listen());
const addresses = Object.values(networkInterfaces()).flat().filter((a) => a && a.family === 'IPv4' && !a.internal);
console.log('SKYHOOP server is running. Open one of these in a browser on each computer:');
console.log(`  http://localhost:${port}   (this computer)`);
for (const a of addresses) console.log(`  http://${a.address}:${port}`);
console.log('Everybody signs in with a nickname and flies the same city; the matches start in its arena (Enter there).');

for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.close().then(() => process.exit(0)));

// For tests and tinkering from a Node REPL: the running server (its worlds are server.ctx.hub.worlds).
export { server };
