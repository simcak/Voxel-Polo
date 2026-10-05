// The scenarios of the frontend in Chromium: npm run test:e2e (against the mocks),
// npm run test:e2e:server (the production build against the real server).
import { join } from 'node:path';
import { RIDER_MODES, TAX_RATES } from '../../../shared/src/constants.js';
import { SERVER_CONFIG } from '../../../server/config.js';
import { CONFIG } from '../../config.js';
import { fillInbox } from '../../../server/test/helpers.js';
import { OUT, check, intoWorld, keys, launch, openGame, startGameServer, startServer, wait } from './harness.mjs';

const SETTLE = 900;              // ms for a REST answer and a redraw
const TYPING = 2500;             // ms for an NPC line to be "typed"
const ON_SERVER = process.argv.includes('--server');
const HOUR_MS = 3600e3;
const SKIN_ITEM = 'skin-dragon';   // shared/fixtures/items.json
const SKIN = 'DRAGON';
const FLY_SIM_SEC = 6;           // game seconds of full throttle: long enough to reach top speed
const STEER_SIM_SEC = 1.5;       // game seconds of steering with the mouse
const SIM_WAIT_MS = 120e3;       // a slow (software WebGL) page may need this long for those game seconds

const outcomeOpen = (page) => page.evaluate(() => !document.querySelector('#outcome').hidden);
const ui = (page) => page.evaluate(() => window.skyhoop.ui);
const IN_ARENA = [0, 15, 0];     // world metres over the centre spot of the arena
const WALK_SIM_SEC = 1.5;        // game seconds of running
const BRAKE_SIM_SEC = 0.3;       // game seconds of braking before parking

/** Puts the rider of the page at `at`, standing still, facing east. */
const placeRider = (page, at) => page.evaluate((p) => {
  const r = window.skyhoop.ctx.player;
  r.pos.set(...p);
  r.vel.set(0, 0, 0);
  r.yaw = Math.PI / 2;
  r.orient();
}, at);
const press = async (page, code) => {
  await keys(page, 'keydown', code);
  await keys(page, 'keyup', code);
};
/** Waits `seconds` of game time (a slow page runs the game slower). */
const gameTime = async (page, seconds) => {
  const t0 = await page.evaluate(() => window.skyhoop.ctx.time);
  await page.waitForFunction(([t, d]) => window.skyhoop.ctx.time - t >= d, [t0, seconds], { timeout: SIM_WAIT_MS });
};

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
  /** Every first message in the phone at once (they normally come one by one, a while apart). */
  async fillInbox(page) {
    if (!ON_SERVER) await page.evaluate(() => window.skyhoop.online.dev.fillInbox());
    else {
      await fillInbox(server, await page.evaluate(() => window.skyhoop.online.profile.id));
    }
    await page.evaluate(() => window.skyhoop.online.refreshInbox());
  },
  /** Earned badges onto the chain: the demo badge of the mocks, the worker of the server (on its sample chain). */
  async mintBadges(page) {
    if (!ON_SERVER) return page.evaluate(() => window.skyhoop.online.dev.mintDemoBadges());
    return server.ctx.services.badges.mintPending();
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
    await page.waitForFunction(() => window.skyhoop.shared && window.skyhoop.sim.phase === 'roam');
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
    await hooks.fillInbox(page);
    await page.keyboard.press('KeyP');
    await page.click('.apptile:has-text("Pošta")');
    await page.click('.inbox__item:has-text("Lena")');
    await page.click('.video__play');
    await wait(SETTLE);
    await page.click('.inbox__actions button:has-text("Nahlásit")');
    await page.waitForSelector('#outcome .verdict--good');
    await page.screenshot({ path: join(OUT, 'e2e-inbox-scam.png') });
  },

  /** Reporting the airdrop earns a badge: a toast, and the Badges app of the phone lists it as earned. */
  async badgeEarned(page) {
    await intoWorld(page);
    await page.evaluate(() => window.skyhoop.openPanel('phone', { app: 'badges' }));
    await page.waitForSelector('.badge-card');
    check(!(await page.textContent('.phone__screen')).includes('null'), 'no badge yet: nothing reads “null”');
    await page.evaluate(() => window.skyhoop.closePanel());
    await hooks.fillInbox(page);
    await page.keyboard.press('KeyP');
    await page.click('.apptile:has-text("Pošta")');
    await page.click('.inbox__item:has-text("Airdrop")');
    await page.click('.inbox__actions button:has-text("Nahlásit")');
    await page.waitForSelector('#outcome .verdict--good');
    await page.keyboard.press('Enter');
    await page.waitForSelector('.toast--badge');
    await page.evaluate(() => window.skyhoop.openPanel('phone', { app: 'badges' }));
    await page.waitForSelector('.badge-card--pending, .badge-card--minted');
    check(await page.isVisible('.badge-card:has-text("Strážce klíčů")'), 'the badge of the airdrop is listed');
    await page.screenshot({ path: join(OUT, 'e2e-badge.png') });

    // On the chain: the story of its transaction, Back to the list.
    await hooks.mintBadges(page);
    await page.click('[data-focus-key="story-DRAINER_DODGER"]');
    await page.waitForSelector('.badge-story__signature');
    check(await page.isVisible('.phone__screen li:has-text("Program Token-2022")'), 'the steps of the transaction, in words');
    await page.screenshot({ path: join(OUT, 'e2e-badge-story.png') });
    await page.click('.phone__navbtn >> nth=0');
    await page.waitForSelector('.badge-card--minted');
    check(!(await page.isVisible('.badge-card a[href*="explorer"]')), 'sample signatures do not lead to the real explorer');

    // The server checks nothing itself: the verify page asks "Solana" (here the sample chain) for the address.
    const verifyUrl = await page.evaluate(() => window.skyhoop.online.stores.badges.get().verifyUrl);
    check(!!verifyUrl === ON_SERVER, 'a verify page only where a server with a chain is');
    if (!ON_SERVER) return;
    const owner = await page.evaluate(() => window.skyhoop.online.stores.badges.get().earned[0].owner);
    const verify = await page.context().browser().newPage();
    await verify.goto(new URL(`${verifyUrl}?address=${owner}&lang=en`, page.url()).href);
    await verify.waitForSelector('li.genuine');
    check((await verify.locator('li').count()) === 1, 'only the genuine badges of the address, nothing else on it');
    await verify.screenshot({ path: join(OUT, 'e2e-verify.png') });
    // A transaction id works too: just the one badge it minted.
    const signature = await page.evaluate(() => window.skyhoop.online.stores.badges.get().earned[0].signature);
    await verify.goto(new URL(`${verifyUrl}?lang=en`, page.url()).href);
    await verify.fill('#address', signature);
    await verify.click('button[type=submit]');
    await verify.waitForSelector('li.genuine');
    check((await verify.locator('li').count()) === 1 && (await verify.inputValue('#address')) === signature, 'the badge of that transaction only');

    // Another badge: the same address now verifies both.
    await page.evaluate(async () => {
      const online = window.skyhoop.online;
      await online.refreshInbox();
      const prince = online.stores.inbox.get().messages.find((m) => m.subject.startsWith('DŮVĚRNÉ'));
      online.inboxAction(prince.id, 'REPORT'); // resolves once its outcome is closed: below
    });
    await page.waitForSelector('#outcome .outcome');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => window.skyhoop.online.stores.badges.get().earned.length === 2);
    await hooks.mintBadges(page);
    await verify.goto(new URL(`${verifyUrl}?address=${owner}&lang=en`, page.url()).href);
    await verify.waitForFunction(() => document.querySelectorAll('li.genuine').length === 2);
    await verify.screenshot({ path: join(OUT, 'e2e-verify-two.png') });
    await verify.close();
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

  /**
   * In the arena its panel shows; 4 starts a practice without leaving anything: the page stays 'playing', the keys
   * stay the game's and the world object is the same; when it is over the rider is back in the city, in the arena.
   */
  async arenaPractice(page) {
    await intoWorld(page);
    await page.evaluate(() => (window.__world = window.skyhoop.world));
    await placeRider(page, IN_ARENA);
    await page.waitForFunction(() => !document.querySelector('[data-arena]').hidden);
    await page.screenshot({ path: join(OUT, 'e2e-arena-panel.png') });
    await press(page, 'Digit4');
    await page.waitForFunction(() => window.skyhoop.inPractice);
    const during = await page.evaluate(() => [window.skyhoop.ui, window.skyhoop.input.captureKeys, window.skyhoop.world === window.__world]);
    check(during[0] === 'playing' && during[1], `practice in the game itself (${during})`);
    check(during[2], 'the world stays the same object');
    await page.evaluate(() => window.skyhoop.localSim.setPhase('over'));
    await page.waitForFunction(() => window.skyhoop.sim.phase === 'roam');
    const after = await page.evaluate(() => [window.skyhoop.atArena, window.skyhoop.world === window.__world, window.skyhoop.arenaResult?.practice]);
    check(after[0], 'back in the city, in the arena');
    check(after[1], 'the city was not built again');
    check(after[2], 'the result of the practice shows');
  },

  /** B parks low and slow, Shift runs, the world gets the mode and the scooter; next to the scooter B climbs on. */
  async parkAndWalk(page) {
    await intoWorld(page);
    await keys(page, 'keydown', 'KeyS'); // braked to a hover, low over the square
    await page.evaluate(() => {
      const r = window.skyhoop.ctx.player;
      r.pos.y = window.skyhoop.ctx.pitch.groundAt(r.pos) + 1;
      r.vel.set(0, 0, 0);
      r.speed = 0;
    });
    await gameTime(page, BRAKE_SIM_SEC);
    await press(page, 'KeyB');
    await keys(page, 'keyup', 'KeyS');
    await page.waitForFunction(() => window.skyhoop.ctx.player.mode === 'walk', null, { timeout: SIM_WAIT_MS }); // B parks
    const from = await page.evaluate(() => window.skyhoop.ctx.player.pos.toArray());
    await keys(page, 'keydown', 'KeyW', 'ShiftLeft');
    await gameTime(page, WALK_SIM_SEC);
    await keys(page, 'keyup', 'KeyW', 'ShiftLeft');
    const walked = await page.evaluate((f) => window.skyhoop.ctx.player.pos.distanceTo({ x: f[0], y: f[1], z: f[2] }), from);
    check(walked > CONFIG.ground.walkSpeed * WALK_SIM_SEC, `ran ${walked.toFixed(1)} m`);
    check((await page.evaluate(() => window.skyhoop.ctx.player.mode)) === 'walk', 'still on foot: walking past does not climb on');
    if (!ON_SERVER) {
      const seen = await page.evaluate(() => [...window.skyhoop.online.dev.server.world.peers.values()][0]);
      check(seen.mode === RIDER_MODES.indexOf('walk') && seen.scooter, 'the world gets the mode and the parked scooter');
    }
    await page.evaluate(() => {
      const r = window.skyhoop.ctx.player;
      r.pos.set(r.scooterPos.x, r.pos.y, r.scooterPos.z);
    });
    await press(page, 'KeyB');
    await page.waitForFunction(() => window.skyhoop.ctx.player.mode === 'fly', null, { timeout: SIM_WAIT_MS });
  },

  /**
   * Somebody else's skin shows on their scooter: on the server a second page equips one and this page's rider of them
   * wears it; the mocks' players are their bots.
   */
  async skinSeenByOthers(page, browser) {
    await intoWorld(page);
    if (!ON_SERVER) {
      await page.waitForFunction(() => window.skyhoop.worldPlayers.players.size > 0);
      const ok = await page.evaluate(() => [...window.skyhoop.worldPlayers.players.values()]
        .every((p) => (p.info.skinId === 'DEFAULT' ? p.rider.skin === null : !!p.rider.skin)));
      check(ok, 'every other player wears their skin');
      return;
    }
    const other = await openGame(browser, server.url);
    try {
      await intoWorld(other.page, { nickname: 'Second' });
      const id = await other.page.evaluate(() => window.skyhoop.online.profile.id);
      server.ctx.inventory.add(id, SKIN_ITEM, 1);
      await other.page.evaluate((item) => window.skyhoop.online.api.equip({ itemId: item }), SKIN_ITEM);
      await page.waitForFunction(([pid, skin]) => window.skyhoop.worldPlayers.players.get(pid)?.info.skinId === skin, [id, SKIN], { timeout: SIM_WAIT_MS });
      check(await page.evaluate((pid) => !!window.skyhoop.worldPlayers.players.get(pid).rider.skin, id), 'their rider wears the skin');
    } finally {
      await other.page.close();
    }
  },

  /** The whole way with the keyboard only: welcome, login, phone, a message, its outcome, back to flying. */
  async keyboardOnly(page) {
    await page.keyboard.press('Enter');
    await page.waitForSelector('#welcome .login');
    await page.keyboard.type('Klavesnice');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => window.skyhoop.sim.phase === 'roam');
    await page.evaluate(() => (window.skyhoop.pause = () => {}));
    await hooks.fillInbox(page);
    await wait(SETTLE);
    await page.keyboard.press('KeyP');
    await page.keyboard.press('Tab');                 // chat → mail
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
    await run(page, browser);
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
