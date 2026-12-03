// Voxel Polo server: serves the game to every computer on the local network (or the internet) and referees the LAN and
// ONLINE matches. Start it with `npm run lan` from the repository root, then open the printed address in a browser on
// each computer. PORT changes the port.
import { existsSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { createServer } from './app.js';
import { SERVER_CONFIG } from './config.js';
import { fromRoot } from './lib/paths.js';

if (!existsSync(fromRoot(SERVER_CONFIG.server.page))) {
  console.error('dist/voxel-polo.html is missing: run `npm run build` first (or use `npm run lan`).');
  process.exit(1);
}

const server = createServer();
const { port } = await server.listen(Number(process.env.PORT) || undefined);
const addresses = Object.values(networkInterfaces()).flat().filter((a) => a && a.family === 'IPv4' && !a.internal);
console.log('Voxel Polo server is running. Open one of these in a browser on each computer:');
console.log(`  http://localhost:${port}   (this computer)`);
for (const a of addresses) console.log(`  http://${a.address}:${port}`);
console.log('LAN: one lobby for everybody here. ONLINE: quick matches, bots fill the free places.');

for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.close().then(() => process.exit(0)));
