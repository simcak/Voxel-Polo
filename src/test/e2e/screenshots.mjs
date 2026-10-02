// WebGL screenshots of the online world over Kraków (and Rome) by day and by night: places, other players, rings.
//   npm run shots  →  E2E_OUT (default a temp folder)
import { join } from 'node:path';
import { OUT, intoWorld, launch, openGame, startServer, wait } from './harness.mjs';

const BUILD = 2500;              // ms for the city details round the camera to build
// Where the camera looks from: the player hovers at `at` facing `yaw` (radians, 0 = +z south) tilted by `pitch`.
const VIEWS = {
  krakow: { at: [-1850, 34, -700], yaw: 0, pitch: -0.12 },
  colosseum: { at: [-855, 70, -560], yaw: 0, pitch: -0.25 },
};

const server = await startServer();
const browser = await launch();
for (const [arena, view] of Object.entries(VIEWS)) {
  for (const daytime of ['noon', 'night']) {
    const { page, errors } = await openGame(browser, server.url);
    await page.evaluate((id) => (window.skyhoop.settings.arena = id), arena);
    await intoWorld(page, { daytime });
    await page.evaluate(({ at, yaw, pitch }) => {
      const game = window.skyhoop;
      // Two other players hold still in front of the camera, waving.
      game.online.dev.server.world.bots.forEach((b, i) => {
        b.speed = 0;
        if (i < 2) Object.assign(b.pos, { x: at[0] + (i ? 12 : -10), y: at[1] + 4, z: at[2] + 40 + i * 25 });
      });
      game.online.dev.server.receive([...game.online.dev.server.peers][0], { t: 'emote:send', emoteId: 'WAVE' });
      const p = game.ctx.player;
      p.pos.set(...at);
      p.vel.set(0, 0, 0);
      p.yaw = yaw;
      p.pitch = pitch;
      p.orient();
      game.cameraRig.snapTo(p);
      game.playerControl.update = () => {}; // keep the view still
    }, view);
    await wait(BUILD);
    const file = join(OUT, `world-${arena}-${daytime}.png`);
    await page.screenshot({ path: file });
    console.log(errors.length ? `✖ ${file}: ${errors.join(' | ')}` : `✔ ${file}`);
    await page.close();
  }
}
await browser.close();
await server.stop();
