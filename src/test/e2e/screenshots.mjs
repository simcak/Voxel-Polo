// WebGL screenshots of every arena by day and by night: a SOLO match from behind the player, and for the arenas with a
// city the flight over it (from the end screen).
//   npm run shots  →  E2E_OUT (default a temp folder)
import { join } from 'node:path';
import { CONFIG } from '../../config.js';
import { OUT, launch, openFromDisk, openGame, wait, waitForPhase, waitForUi } from './harness.mjs';

const BUILD = 2500;              // ms for the city details round the camera to build
const DAYTIMES = ['noon', 'night'];

const server = openFromDisk();
const browser = await launch();
for (const [arena, cfg] of Object.entries(CONFIG.arenas)) {
  for (const daytime of DAYTIMES) {
    const { page, errors } = await openGame(browser, server.url);
    await page.evaluate(([a, d]) => {
      const game = window.voxelPolo;
      Object.assign(game.settings, { arena: a, daytime: d });
      game.startSolo();
    }, [arena, daytime]);
    await waitForPhase(page, 'play');
    await wait(BUILD);
    const shots = [join(OUT, `arena-${arena}-${daytime}.png`)];
    await page.screenshot({ path: shots[0] });
    if (cfg.roam) {
      await page.evaluate(() => window.voxelPolo.flyAround());
      await waitForUi(page, 'playing');
      await wait(BUILD);
      shots.push(join(OUT, `city-${arena}-${daytime}.png`));
      await page.screenshot({ path: shots[1] });
    }
    for (const file of shots) console.log(errors.length ? `✖ ${file}: ${errors.join(' | ')}` : `✔ ${file}`);
    await page.close();
  }
}
await browser.close();
await server.stop();
