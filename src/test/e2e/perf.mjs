// Frame times of the production build in Chromium: the menu (bots behind it) and a SOLO match of every arena, at the
// lowest and the highest quality level, read from the performance meter (?perf, ui/PerfMeter.js).
//   npm run perf  →  one line per arena and level: fps, mean and p95 ms per frame, CPU ms, draw calls, triangles
// Software WebGL is much slower than a graphics card: compare numbers of one computer, before and after a change.
import { CONFIG } from '../../config.js';
import { launch, openFromDisk, openGame, wait, waitForPhase } from './harness.mjs';

const WARM_MS = 2500;            // the city details, the shaders and the first frames settle first
const MEASURE_MS = 6000;
const LEVELS = [CONFIG.quality.levels[0].id, CONFIG.quality.levels.at(-1).id];
const MODES = ['menu', 'solo'];

const server = openFromDisk();
const browser = await launch();
const rows = [];
for (const arena of Object.keys(CONFIG.arenas)) {
  for (const quality of LEVELS) {
    for (const mode of MODES) {
      const { page, errors } = await openGame(browser, `${server.url}?${CONFIG.ui.perf.param}`);
      await page.evaluate(([a, q, m]) => {
        const game = window.voxelPolo;
        Object.assign(game.settings, { arena: a, quality: q, daytime: 'noon' });
        if (m === 'solo') game.startSolo();
        else game.startDemo();
      }, [arena, quality, mode]);
      if (mode === 'solo') await waitForPhase(page, 'play');
      await wait(WARM_MS);
      await page.evaluate(() => {
        const meter = window.voxelPolo.perf;
        meter.frames.length = 0;
        meter.cpu.length = 0;
      });
      await wait(MEASURE_MS);
      const s = await page.evaluate(() => window.voxelPolo.perf.summary());
      rows.push({ arena, quality, mode, fps: s.fps.toFixed(1), frame: s.frame.toFixed(1), p95: s.p95.toFixed(1), cpu: s.cpu.toFixed(1), calls: s.calls, triangles: `${(s.triangles / 1000).toFixed(0)}k`, errors: errors.length });
      await page.close();
    }
  }
}
console.table(rows);
await browser.close();
await server.stop();
