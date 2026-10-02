// Browser tests of the game against the mocks: an esbuild development server with __MOCKS__ on, Chromium with WebGL.
//   E2E_PORT (default 5199) · E2E_OUT: where screenshots go (default a temp folder) · E2E_HEADED=1 shows the browser.
import { context } from 'esbuild';
import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';

const PORT = Number(process.env.E2E_PORT) || 5199;
export const OUT = process.env.E2E_OUT || join(tmpdir(), 'skyhoop-e2e');
const VIEWPORT = { width: 1280, height: 800 };
// WebGL in headless Chromium: ANGLE on Metal on a Mac, its default elsewhere.
const ARGS = ['--ignore-gpu-blocklist', '--enable-gpu', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : [])];

export const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Builds src/ like dev.mjs (with the mocks) and serves the project folder. */
export async function startServer() {
  const ctx = await context({
    entryPoints: ['src/main.js'], bundle: true, format: 'esm', outdir: 'dev', target: 'es2020', define: { __MOCKS__: 'true' }, logLevel: 'error',
  });
  await ctx.rebuild();
  await ctx.serve({ servedir: '.', port: PORT });
  return { url: `http://localhost:${PORT}/`, stop: () => ctx.dispose() };
}

export async function launch() {
  mkdirSync(OUT, { recursive: true });
  return chromium.launch({ headless: !process.env.E2E_HEADED, args: ARGS });
}

/** A fresh page (clean storage) with the game loaded; `errors` collects page errors. */
export async function openGame(browser, url) {
  const page = await browser.newPage({ viewport: VIEWPORT });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(m.text()));
  await page.goto(url);
  await page.waitForFunction(() => window.skyhoop?.world);
  return { page, errors };
}

/** Signs in through the API of the page and takes off over Kraków (the welcome is already done). */
export async function intoWorld(page, { daytime = 'noon' } = {}) {
  await page.evaluate(async (time) => {
    const game = window.skyhoop;
    Object.assign(game.settings, { daytime: time, welcomed: true });
    game.welcome.done();
    await game.online.ready;
    await game.online.login('Tester', game.settings.locale);
    game.startWorld();
    game.pause = () => {}; // a headless page has no pointer lock to lose
  }, daytime);
  await page.waitForFunction(() => window.skyhoop.online.stores.world.get().pois.length > 0);
}

/** Holds or releases keys of the game (KeyboardEvent codes). */
export const keys = (page, type, ...codes) => page.evaluate(([t, list]) => list.forEach((code) => window.dispatchEvent(new KeyboardEvent(t, { code }))), [type, codes]);

export function check(condition, message) {
  if (!condition) throw new Error(message);
}
