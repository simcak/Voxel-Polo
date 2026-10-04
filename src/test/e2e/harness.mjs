// Browser tests of the game in Chromium with WebGL: against the mocks (an esbuild development server with __MOCKS__ on),
// or with --server against the real server (server/app.js serving the production build, on a fresh database).
//   E2E_PORT (default 5199) · E2E_OUT: where screenshots go (default a temp folder) · E2E_HEADED=1 shows the browser.
import { context } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../..');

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
  return { url: `http://localhost:${PORT}/?mocks`, stop: () => ctx.dispose() };
}

/**
 * Builds dist/ like `npm run build` and starts the real server on a database of its own (deleted afterwards).
 * `ctx` is the server's (services, clock) for the hooks of the scenarios.
 */
export async function startGameServer() {
  execFileSync(process.execPath, ['build.mjs'], { cwd: ROOT, stdio: 'ignore' });
  const { createServer } = await import('../../../server/app.js');
  const dir = mkdtempSync(join(tmpdir(), 'skyhoop-e2e-db-'));
  // The sample chain: badges reach "Solana" at once and the verify page answers from canned data (no funded key needed).
  const server = await createServer({ dbPath: join(dir, 'e2e.db'), env: { JWT_SECRET: 'e2e', SOLANA_SAMPLE: '1' }, logger: { level: 'error' } });
  await server.listen(PORT, '127.0.0.1');
  return {
    url: `http://127.0.0.1:${PORT}/`,
    ctx: server.ctx,
    stop: async () => {
      await server.close();
      rmSync(dir, { recursive: true, force: true });
    },
  };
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

/**
 * Signs in through the API of the page and takes off over Kraków (the welcome is already done). The sky of the shared
 * world is the server's: with the mocks `daytime` sets theirs.
 */
export async function intoWorld(page, { daytime = 'noon', nickname = 'Tester' } = {}) {
  await page.evaluate(async ([time, name]) => {
    const game = window.skyhoop;
    Object.assign(game.settings, { daytime: time, welcomed: true });
    game.welcome.done();
    await game.online.ready;
    await game.online.login(name, game.settings.locale);
    game.online.dev?.setDaytime(time);
    game.startWorld();
    game.pause = () => {}; // a headless page has no pointer lock to lose
  }, [daytime, nickname]);
  await page.waitForFunction(() => window.skyhoop.online.stores.world.get().pois.length > 0 && window.skyhoop.online.stores.wallet.get().wallet);
}

/** Holds or releases keys of the game (KeyboardEvent codes). */
export const keys = (page, type, ...codes) => page.evaluate(([t, list]) => list.forEach((code) => window.dispatchEvent(new KeyboardEvent(t, { code }))), [type, codes]);

export function check(condition, message) {
  if (!condition) throw new Error(message);
}
