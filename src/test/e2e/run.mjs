// The scenarios of the frontend in Chromium: npm run test:e2e (against the mocks),
// npm run test:e2e:server (the production build against the real server).
import { join } from 'node:path';
import { TAX_RATES } from '../../../shared/src/constants.js';
import { SERVER_CONFIG } from '../../../server/config.js';
import { OUT, check, intoWorld, keys, launch, openGame, startGameServer, startServer, wait } from './harness.mjs';

const SETTLE = 900;              // ms for a REST answer and a redraw
const TYPING = 2500;             // ms for an NPC line to be "typed"
const ON_SERVER = process.argv.includes('--server');
const HOUR_MS = 3600e3;
const FLY_SIM_SEC = 6;           // game seconds of full throttle: long enough to reach top speed
const STEER_SIM_SEC = 1.5;       // game seconds of steering with the mouse
const SIM_WAIT_MS = 120e3;       // a slow (software WebGL) page may need this long for those game seconds

const outcomeOpen = (page) => page.evaluate(() => !document.querySelector('#outcome').hidden);
const ui = (page) => page.evaluate(() => window.skyhoop.ui);

/** Hooks the scenarios need from the backend: the DevPanel of the mocks, or the services of the real server. */
const backend = (server) => ({
  /** An overdue tax debt of `amount` coins: the restrictions come over the realtime connection. */
  async overdueTax(page, amount) {
    if (!ON_SERVER) return page.evaluate((a) => window.skyhoop.online.dev.setTaxDebt(a, true), amount);
    const { ctx } = server;
    const playerId = await page.evaluate(() => window.skyhoop.online.profile.id);
    const T = SERVER_CONFIG.taxes;
    // Business income is taxed later, through a liability; past its due date come the late fee and the restrictions.
    ctx.payIncome(playerId, { gross: Math.round(amount / TAX_RATES.INCOME), reasonCode: T.liableReasons[0], description: 'e2e' });
    ctx.clock.advance((T.dueHours + 1) * HOUR_MS);
    ctx.services.taxes.checkOverdue();
  },
});

const scenarios = {
  /** First start: welcome, login, phone, Bob in the chat, the outcome with before/after tax. */
  async welcomeBobOutcome(page) {
    check(await page.isVisible('#welcome .welcome'), 'the welcome shows on the first start');
    await page.keyboard.press('Enter');
    await page.waitForSelector('#welcome .login');
    await page.keyboard.type('Tester');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => window.skyhoop.mode === 'online' && window.skyhoop.sim.phase === 'roam');
    await page.evaluate(() => (window.skyhoop.pause = () => {}));
    await wait(SETTLE);
    await page.keyboard.press('KeyP');
    check((await ui(page)) === 'phone', 'P opens the phone');
    await page.click('.apptile >> nth=2'); // quests
    await page.click('.quest button:has-text("Promluvit si")');
    await wait(TYPING);
    await page.click('.chat__choices button >> nth=1'); // "better not"
    await wait(TYPING);
    await page.fill('.chat__form textarea', 'Počkej a dospoř si to');
    await page.click('.chat__form button[type=submit]');
    await page.waitForSelector('#outcome .outcome', { timeout: TYPING * 3 });
    check(await page.isVisible('.outcome__tax'), 'the outcome shows before and after tax');
    check(await page.isVisible('.outcome__alts .card'), 'the outcome shows the other paths');
    await page.screenshot({ path: join(OUT, 'e2e-bob-outcome.png') });
  },

  /** A scam in the inbox: report it, a good outcome; the deepfake video plays. */
  async inboxScam(page) {
    await intoWorld(page);
    await page.keyboard.press('KeyP');
    await page.click('.apptile:has-text("Zprávy")');
    await page.click('.inbox__item:has-text("Lena")');
    await page.click('.video__play');
    await wait(SETTLE);
    await page.click('.inbox__actions button:has-text("Nahlásit")');
    await page.waitForSelector('#outcome .verdict--good');
    await page.screenshot({ path: join(OUT, 'e2e-inbox-scam.png') });
  },

  /** A purchase shows price + VAT + fees = total and costs exactly the total. */
  async purchaseWithVat(page) {
    await intoWorld(page);
    const before = await page.evaluate(() => window.skyhoop.online.stores.wallet.get().wallet.coins);
    await page.evaluate(() => window.skyhoop.interact(window.skyhoop.online.stores.world.get().pois.find((p) => p.refId === 'krk-sukiennice')));
    await page.click('.offer >> nth=0');
    const total = await page.evaluate(() => {
      const rows = [...document.querySelectorAll('.pricebreak tr')].map((r) => r.lastElementChild.textContent);
      return { rows: rows.length, total: Number(rows.at(-1).replace(/\D/g, '')) };
    });
    check(total.rows === 4, 'price, VAT, fees and the total');
    await page.click('.offer__detail button');
    await page.waitForSelector('#outcome .outcome');
    await wait(SETTLE);
    const after = await page.evaluate(() => window.skyhoop.online.stores.wallet.get().wallet.coins);
    check(before - after === total.total, `paid ${before - after}, the total was ${total.total}`);
  },

  /** An overdue tax: the boost greys out and the flight is slower; paying gives both back. */
  async taxDebtRestricts(page) {
    await intoWorld(page);
    const fly = async () => {
      await page.evaluate(() => {
        const p = window.skyhoop.ctx.player;
        p.pos.set(-1900, 60, -450);
        p.vel.set(0, 0, 0);
        p.yaw = Math.PI / 2;
        p.pitch = 0;
        p.orient();
      });
      await keys(page, 'keydown', 'KeyW', 'Space');
      // Game time, not real time: a slow page runs the game slower (CONFIG.graphics.maxFrameStep).
      const t0 = await page.evaluate(() => window.skyhoop.ctx.time);
      await page.waitForFunction(([t, d]) => window.skyhoop.ctx.time - t >= d, [t0, FLY_SIM_SEC], { timeout: SIM_WAIT_MS });
      const v = await page.evaluate(() => window.skyhoop.ctx.player.vel.length());
      await keys(page, 'keyup', 'KeyW', 'Space');
      return v;
    };
    const free = await fly();
    await hooks.overdueTax(page, 300);
    await wait(SETTLE);
    const taxed = await fly();
    check(await page.evaluate(() => document.querySelector('[data-boost]').classList.contains('is-locked')), 'the boost meter is locked');
    check(await page.isVisible('[data-restriction]'), 'the HUD says why');
    check(taxed < free * 0.7, `slower: ${taxed.toFixed(1)} vs ${free.toFixed(1)} m/s`);
    await page.screenshot({ path: join(OUT, 'e2e-tax-restricted.png') });
    await page.evaluate(() => window.skyhoop.online.api.payTaxes().then(() => window.skyhoop.online.refreshWallet()));
    await wait(SETTLE);
    check((await page.evaluate(() => window.skyhoop.online.restrictions.length)) === 0, 'paying lifts the restrictions');
  },

  /**
   * W held (with the key repeat of the system) while the mouse moves: the rider speeds up and turns at once, with the
   * mouse locked (movementX) and without the lock (the cursor steers like a joystick).
   */
  async steerWhileFlying(page) {
    await intoWorld(page);
    for (const mode of ['locked', 'joystick']) {
      const r = await page.evaluate(async ([m, steerFor]) => {
        const { input, ctx } = window.skyhoop;
        const p = ctx.player;
        p.pos.set(-1900, 60, -450);
        p.vel.set(0, 0, 0);
        p.yaw = Math.PI / 2;
        p.pitch = 0;
        p.orient();
        Object.assign(input, m === 'locked' ? { locked: true, lockedAt: 0 } : { locked: false, lockErrors: 2 });
        const yaw0 = p.yaw;
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }));
        const t0 = ctx.time; // game time: a slow page runs the game slower
        while (ctx.time - t0 < steerFor) {
          await new Promise((resolve) => setTimeout(resolve, 50));
          window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', repeat: true }));
          window.dispatchEvent(new MouseEvent('mousemove', m === 'locked'
            ? { movementX: 10 }
            : { clientX: innerWidth * 0.9, clientY: innerHeight / 2 }));
        }
        const d = p.yaw - yaw0;
        const out = { turned: Math.atan2(Math.sin(d), Math.cos(d)), speed: p.vel.length() };
        window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW' }));
        Object.assign(input, { locked: false, lockErrors: 0 });
        return out;
      }, [mode, STEER_SIM_SEC]);
      check(r.speed > 5, `${mode}: W speeds up while the mouse moves (${r.speed.toFixed(1)} m/s)`);
      check(r.turned < -0.1, `${mode}: the mouse turns right while W is held (${r.turned.toFixed(2)} rad)`);
    }
  },

  /** M opens the map of the city, Esc closes it. */
  async mapKey(page) {
    await intoWorld(page);
    await page.keyboard.press('KeyM');
    check((await ui(page)) === 'map' && (await page.isVisible('#fullmap .fullmap')), 'M opens the map');
    await page.screenshot({ path: join(OUT, 'e2e-map.png') });
    await page.keyboard.press('Escape');
    check((await ui(page)) === 'playing', 'Esc closes it');
  },

  /** G opens the emote wheel, 1 sends the first emote, which floats over the rider. */
  async emoteWheel(page) {
    await intoWorld(page);
    await page.keyboard.down('KeyG');
    check(await page.isVisible('#emotes .wheel'), 'G opens the wheel');
    await page.keyboard.press('Digit1');
    await page.keyboard.up('KeyG');
    await wait(SETTLE);
    check(!(await page.isVisible('#emotes .wheel')), 'a pick closes it');
    check(await page.evaluate(() => window.skyhoop.worldPlayers.emotes.length > 0), 'the emote shows');
  },

  /** The whole way with the keyboard only: welcome, login, phone, a message, its outcome, back to flying. */
  async keyboardOnly(page) {
    await page.keyboard.press('Enter');
    await page.waitForSelector('#welcome .login');
    await page.keyboard.type('Klavesnice');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => window.skyhoop.sim.phase === 'roam');
    await page.evaluate(() => (window.skyhoop.pause = () => {}));
    await wait(SETTLE);
    await page.keyboard.press('KeyP');
    await page.keyboard.press('Tab');                 // chat → messages
    await page.keyboard.press('Enter');
    await wait(SETTLE);
    await page.keyboard.press('Enter');               // the first message
    await wait(SETTLE);
    const actions = await page.$$eval('.inbox__actions button', (b) => b.length);
    check(actions > 0, 'the message offers actions');
    for (let i = 0; i < 12 && !(await page.evaluate(() => document.activeElement?.closest('.inbox__actions'))); i++) await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    await page.waitForSelector('#outcome .outcome');
    await page.keyboard.press('Enter');               // got it
    check(!(await outcomeOpen(page)), 'Enter closes the outcome');
    for (let i = 0; i < 3; i++) await page.keyboard.press('Escape');
    check((await ui(page)) === 'playing', 'Esc goes back to flying');
  },
};

const server = ON_SERVER ? await startGameServer() : await startServer();
const hooks = backend(server);
const browser = await launch();
let failed = 0;
for (const [name, run] of Object.entries(scenarios)) {
  const { page, errors } = await openGame(browser, server.url);
  try {
    await run(page);
    check(!errors.length, `page errors: ${errors.join(' | ')}`);
    console.log(`✔ ${name}`);
  } catch (err) {
    failed++;
    console.log(`✖ ${name}: ${err.message}`);
    await page.screenshot({ path: join(OUT, `e2e-failed-${name}.png`) }).catch(() => {});
  }
  await page.close();
}
await browser.close();
await server.stop();
console.log(`${ON_SERVER ? 'server' : 'mocks'}: ${Object.keys(scenarios).length - failed} passed, ${failed} failed · screenshots in ${OUT}`);
process.exit(failed ? 1 : 0);
