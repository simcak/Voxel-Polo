// Browser tests of the game in Chromium with WebGL, always on the production build (dist/voxel-polo.html, built first):
// opened from the disk like a double-click (SOLO only), or with --server from the real server (server/app.js) for LAN
// and ONLINE.
//   E2E_PORT (default 5199) · E2E_OUT: where screenshots go (default a temp folder) · E2E_HEADED=1 shows the browser.
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../..');

const PORT = Number(process.env.E2E_PORT) || 5199;
export const OUT = process.env.E2E_OUT || join(tmpdir(), 'voxel-polo-e2e');
const VIEWPORT = { width: 1280, height: 800 };
// WebGL in headless Chromium: ANGLE on Metal on a Mac, its default elsewhere.
const ARGS = ['--ignore-gpu-blocklist', '--enable-gpu', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : [])];
const SIM_WAIT_MS = 120e3;       // a slow (software WebGL) page may need this long for a few game seconds

export const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const buildDist = () => execFileSync(process.execPath, ['build.mjs'], { cwd: ROOT, stdio: 'ignore' });

/** The production build opened from the disk: no server, so SOLO and the garage only. */
export function openFromDisk() {
  buildDist();
  return { url: pathToFileURL(join(ROOT, 'dist/voxel-polo.html')).href, hub: null, stop: async () => {} };
}

/** The production build from the real server; `hub` is its lobby and line-ups, for the hooks of the scenarios. */
export async function startGameServer() {
  buildDist();
  const { createServer } = await import('../../../server/app.js');
  const server = createServer();
  await server.listen(PORT, '127.0.0.1');
  return { url: `http://127.0.0.1:${PORT}/`, hub: server.hub, stop: () => server.close() };
}

export async function launch() {
  mkdirSync(OUT, { recursive: true });
  return chromium.launch({ headless: !process.env.E2E_HEADED, args: ARGS });
}

/** A fresh page (clean storage) with the game on its menu; `errors` collects page errors. */
export async function openGame(browser, url) {
  const page = await browser.newPage({ viewport: VIEWPORT });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource|net::ERR_/.test(m.text()) && errors.push(m.text()));
  await page.goto(url);
  await waitForUi(page, 'menu');
  return { page, errors };
}

/** Waits for the state of the page: 'menu' | 'playing' | 'paused' | 'over'. */
export const waitForUi = (page, ui) => page.waitForFunction((u) => window.voxelPolo?.ui === u, ui, { timeout: SIM_WAIT_MS });

/** Waits for the phase of the match the page plays ('countdown', 'play', 'roam' …). */
export const waitForPhase = (page, phase) => page.waitForFunction((p) => window.voxelPolo.sim.phase === p, phase, { timeout: SIM_WAIT_MS });

/** A mode of the main menu (solo, lan, online, garage), clicked. */
export const clickMode = (page, mode) => page.click(`[data-mode="${mode}"]`);

export function check(condition, message) {
  if (!condition) throw new Error(message);
}
