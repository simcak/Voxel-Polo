// The scenarios of the game in Chromium: npm run test:e2e (the build opened from the disk: SOLO, the garage, the secret
// flight round a city), npm run test:e2e:server (two pages against the real server: the LAN lobby, an ONLINE quick match).
//   E2E_ONLY=soloMatch,garagePersists runs just those.
import { join } from 'node:path';
import { CONFIG } from '../../config.js';
import { SKIN_IDS } from '../../rules/kits.js';
import {
  OUT, check, clickMode, launch, openFromDisk, openGame, startGameServer, waitForPhase, waitForUi,
} from './harness.mjs';

const ON_SERVER = process.argv.includes('--server');
const STEER_SIM_SEC = 1.5;       // game seconds of steering with the mouse
const MAX_TABS = 60;             // Tab presses to reach a button of the menu
const ARENAS = Object.keys(CONFIG.arenas);
const SKIN = SKIN_IDS[1];        // a skin that is not the team colours
const PART = ['engine', 'turbo'];

const game = (page, fn, arg) => page.evaluate(fn, arg);
const pickArena = (page, id) => page.locator('[data-arena-choices] .choice').nth(ARENAS.indexOf(id)).click();

/** SOLO from the menu in `arena`: the match counted down and on. */
async function playSolo(page, arena = 'meadow') {
  await clickMode(page, 'solo');
  await pickArena(page, arena);
  await page.click('[data-play]');
  await waitForUi(page, 'playing');
  await waitForPhase(page, 'play');
}

/** The first team gets a point ahead and the match ends (as if it reached the target): the end screen comes. */
async function endSolo(page) {
  await game(page, () => {
    const m = window.voxelPolo.ctx.match;
    m.score[m.teams[0]] += 1;
    m.finish('target');
  });
  await waitForUi(page, 'over');
}

/** Esc: the pause, once the browser has let the mouse go (a quicker Resume than any hand would meet the late unlock). */
async function pauseByEsc(page) {
  await page.keyboard.press('Escape');
  await waitForUi(page, 'paused');
  await page.waitForFunction(() => !window.voxelPolo.input.locked);
}

/** Presses Tab until `selector` has the focus. */
async function tabTo(page, selector) {
  for (let i = 0; i < MAX_TABS; i++) {
    if (await game(page, (s) => document.activeElement?.matches(s), selector)) return;
    await page.keyboard.press('Tab');
  }
  throw new Error(`Tab never reached ${selector}`);
}

/** The secret of the end screen is not shown anywhere: nothing on the page names the flight or the code. */
async function flightHidden(page) {
  const text = (await page.textContent('#end')).toLowerCase();
  check(!text.includes(CONFIG.ui.flyCode.toLowerCase()), 'the code is a secret');
  for (const arena of ARENAS) {
    const city = CONFIG.arenas[arena].roam?.city;
    if (city) check(!text.includes(city.toLowerCase()), `the end screen says nothing of ${city}`);
  }
}

/** The free flight over the city of `arena`, typed on its end screen (ui.flyCode), then Esc, the pause and the menu. */
async function flyAround(page, arena) {
  await playSolo(page, arena);
  await endSolo(page);
  await flightHidden(page);
  await page.keyboard.type(CONFIG.ui.flyCode);
  await waitForUi(page, 'playing');
  check((await game(page, () => window.voxelPolo.sim.phase)) === 'roam', 'just flying: no match');
  check(await game(page, () => document.querySelector('#hud').classList.contains('is-roam')), 'the HUD of the flight');
  await page.waitForFunction(() => document.querySelector('[data-place]').textContent.trim() !== '');
  check(await page.isVisible('[data-citymap]'), 'the map of the city');
  check((await page.locator('[data-indicators] .indicator:visible').count()) === 0, 'nothing of the match to go for');
  await page.screenshot({ path: join(OUT, `e2e-fly-${arena}.png`) });
  await pauseByEsc(page);
  check(await page.isHidden('[data-guide-box]'), 'no role to guide over the city');
  await page.click('[data-quit]');
  await waitForUi(page, 'menu');
}

/** The nickname of a LAN or ONLINE page. */
async function rename(page, name) {
  const field = page.locator('[data-net-name]');
  await field.fill(name);
  await field.blur(); // `change`
}

/** A skin and a part of the garage for this browser (the garage scenario clicks them; here they only travel). */
const equip = (page) => game(page, ([skin, [slot, part]]) => {
  const g = window.voxelPolo;
  g.settings.skinId = skin;
  g.settings.gear[slot] = part;
  g.profileChanged();
}, [SKIN, PART]);

/** On `page` the rider of `name` as the server says: a person (or a bot now), the skin, the parts. */
const riderOf = (page, name) => game(page, (n) => {
  const r = window.voxelPolo.ctx.riders.find((x) => x.name === n);
  return r && { human: r.human, skinId: r.skinId, loadout: r.loadout, tagged: window.voxelPolo.mirror.tags().some((t) => t.name === n) };
}, name);

/** The other person's rider on `page` wears their skin and parts and has a name tag. */
async function seesSecond(page) {
  await page.waitForFunction(() => window.voxelPolo.ctx.riders.some((r) => r.name === 'Second' && r.human));
  const r = await riderOf(page, 'Second');
  check(r.skinId === SKIN, `their skin (${r.skinId})`);
  check(r.loadout[PART[0]] === PART[1], `their parts (${JSON.stringify(r.loadout)})`);
  check(r.tagged, 'their name tag');
}

/** The second page leaves the match from the pause: a bot flies on with its rider. */
async function secondLeaves(page, second) {
  await pauseByEsc(second);
  await second.click('[data-quit]');
  await waitForUi(second, 'menu');
  await page.waitForFunction(() => !window.voxelPolo.ctx.riders.some((r) => r.name === 'Second'));
}

const offline = {
  /** Opened from the disk: SOLO and the garage; LAN and ONLINE need a server and say so. */
  async offlineMenu(page) {
    check(await page.isEnabled('[data-mode="solo"]') && await page.isEnabled('[data-mode="garage"]'), 'SOLO and the garage work');
    for (const mode of ['lan', 'online']) {
      check(await page.isDisabled(`[data-mode="${mode}"]`), `${mode} is greyed out`);
      check((await page.textContent(`[data-${mode}-sub]`)) === CONFIG.ui.menu.serverOff, `${mode} says why`);
    }
    check((await game(page, () => window.voxelPolo.sim.phase)) === 'play', 'bots play behind the menu');
    await page.screenshot({ path: join(OUT, 'e2e-menu.png') });
  },

  /** A SOLO match from the menu: the role and team picked, the end screen, Play again; no flight round a meadow. */
  async soloMatch(page) {
    await clickMode(page, 'solo');
    const pick = await game(page, () => ({ team: window.voxelPolo.settings.team, role: window.voxelPolo.settings.role }));
    await pickArena(page, 'meadow');
    await page.click('[data-play]');
    await waitForUi(page, 'playing');
    check((await game(page, () => window.voxelPolo.sim.phase)) === 'countdown', 'the match counts down');
    await waitForPhase(page, 'play');
    const me = await game(page, () => ({ team: window.voxelPolo.ctx.player.team, role: window.voxelPolo.ctx.player.role }));
    check(me.team === pick.team && me.role === pick.role, `the team and role picked (${me.team} ${me.role})`);
    await page.screenshot({ path: join(OUT, 'e2e-solo.png') });
    await endSolo(page);
    check(await page.isVisible('#end [data-end-title]'), 'the end screen');
    await flightHidden(page);
    await page.keyboard.type(CONFIG.ui.flyCode);
    check((await game(page, () => window.voxelPolo.ui)) === 'over', 'the code does nothing on a meadow: no city to fly round');
    await page.click('[data-again]');
    await waitForUi(page, 'playing');
    check((await game(page, () => Object.values(window.voxelPolo.ctx.match.score).every((s) => s === 0))), 'Play again: a new match');
  },

  /**
   * W held (with the key repeat of the system) while the mouse moves: the rider speeds up and turns at once, with the
   * mouse locked (movementX) and without the lock (the cursor steers like a joystick).
   */
  async steerWhileFlying(page) {
    await playSolo(page);
    for (const mode of ['locked', 'joystick']) {
      const r = await page.evaluate(async ([m, steerFor]) => {
        const { input, ctx } = window.voxelPolo;
        const p = ctx.player;
        p.vel.set(0, 0, 0);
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

  /** The whole way with the keyboard only: SOLO, Play, the pause and back, Play again, out to the menu. */
  async keyboardOnly(page) {
    await page.keyboard.press('Enter');                  // SOLO has the focus
    await tabTo(page, '[data-play]');
    await page.keyboard.press('Enter');
    await waitForUi(page, 'playing');
    await waitForPhase(page, 'play');
    await pauseByEsc(page);
    await page.keyboard.press('Enter');                  // Resume has the focus
    await waitForUi(page, 'playing');
    await endSolo(page);
    await page.keyboard.press('Enter');                  // Play again has the focus
    await waitForUi(page, 'playing');
    await pauseByEsc(page);
    await tabTo(page, '[data-quit]');
    await page.keyboard.press('Enter');
    await waitForUi(page, 'menu');
    check(await game(page, () => document.activeElement?.matches('[data-back]')), 'back on the SOLO page, focus on Back');
  },

  /**
   * The garage step by step: every step shows a tile with a picture for each choice; hovering a part shows its stats
   * ahead of time, picking it goes on; Esc goes a step back, Next and Done go through to home. The paint and the part
   * stay after a reload, the arrow keys move between tiles, and the match flies them.
   */
  async garagePersists(page) {
    const [slot, part] = PART;
    const tiles = page.locator('[data-garage-tiles] .tile');
    const step = () => game(page, () => window.voxelPolo.menus.garageStep);
    const speed = page.locator('[data-garage-stats] tr').nth(CONFIG.garage.stats.indexOf('speed'));
    const up = CONFIG.garage.parts[slot][part].pips.speed;

    await clickMode(page, 'garage');
    await page.waitForSelector('[data-garage-preview] canvas');
    check(await page.locator('#menu .menu').evaluate((n) => n.classList.contains('is-wide')), 'the garage spreads out');
    check((await tiles.count()) === SKIN_IDS.length, `step 1: a tile for every paint (${await tiles.count()})`);
    check((await page.locator('[data-garage-tiles] .tile canvas').count()) === SKIN_IDS.length, 'each with a picture');
    await tiles.nth(SKIN_IDS.indexOf(SKIN)).click();
    check((await step()) === 1 + CONFIG.garage.slots.indexOf(slot), 'picking a paint goes on to the engine');
    const tile = tiles.nth(Object.keys(CONFIG.garage.parts[slot]).indexOf(part));
    await tile.hover();
    check((await speed.locator('.is-gain').count()) === up, `hovering shows +${up} speed ahead of time`);
    await page.screenshot({ path: join(OUT, 'e2e-garage.png') });
    await tile.click();
    await page.mouse.move(0, 0);
    check((await speed.locator('.is-up').count()) === up && (await speed.locator('.is-gain').count()) === 0, `+${up} speed picked`);
    await page.keyboard.press('Escape');
    check((await step()) === CONFIG.garage.slots.indexOf(slot) + 1, 'Esc: a step back');
    check((await page.locator('[data-garage-tiles] .tile[aria-pressed="true"]').count()) === 1, 'one part picked');
    while ((await step()) > 0) await page.click('[data-garage-prev]');
    for (let i = 0; i < CONFIG.garage.slots.length + 1; i++) await page.click('[data-garage-next]');
    check((await page.locator('.garage__summary').count()) === 1, 'Ready: the summary');
    await page.click('[data-garage-next]');
    check((await game(page, () => window.voxelPolo.menus.mode)) === 'home', 'Done: home');
    check((await page.locator('[data-garage-preview] canvas').count()) === 0, 'the preview lets its WebGL go');

    await page.reload();
    await waitForUi(page, 'menu');
    const saved = await game(page, () => window.voxelPolo.settings);
    check(saved.skinId === SKIN && saved.gear[slot] === part, `kept after a reload (${saved.skinId}, ${JSON.stringify(saved.gear)})`);
    await clickMode(page, 'garage');
    const picked = page.locator('[data-garage-tiles] .tile[aria-pressed="true"]');
    check((await picked.count()) === 1 && (await tiles.nth(SKIN_IDS.indexOf(SKIN)).getAttribute('aria-pressed')) === 'true', 'the paint picked');
    await picked.focus();
    await page.keyboard.press('ArrowRight');
    const next = SKIN_IDS[(SKIN_IDS.indexOf(SKIN) + 1) % SKIN_IDS.length];
    const name = await page.textContent('[data-garage-name]');
    check(await tiles.nth(SKIN_IDS.indexOf(next)).evaluate((n) => n === document.activeElement), 'an arrow key moves to the next tile');
    check(name === (CONFIG.scooter.skins[next]?.name ?? CONFIG.ui.garage.teamSkin), `and the scooter shows it (${name})`);
    await page.keyboard.press('Escape');
    check((await game(page, () => window.voxelPolo.menus.mode)) === 'home', 'Esc on the first step: home');
    await playSolo(page);
    const me = await game(page, () => {
      const p = window.voxelPolo.ctx.player;
      return { skinId: p.skinId, loadout: p.loadout, speed: p.perf.speed };
    });
    check(me.skinId === SKIN && me.loadout[slot] === part && me.speed > 1, `the match flies them (${JSON.stringify(me)})`);
  },

  /** A gunner typing the word of a beacon types on through a goal (the word has nothing to do with the Comet). */
  async beaconSurvivesGoal(page) {
    await game(page, () => (window.voxelPolo.settings.role = 'gunner'));
    await playSolo(page);
    await page.waitForFunction(() => window.voxelPolo.ctx.beacons.some((b) => b.free));
    await game(page, () => {
      const { ctx } = window.voxelPolo;
      ctx.player.pos.copy(ctx.beacons.find((b) => b.free).pos);
    });
    await page.waitForFunction(() => window.voxelPolo.ctx.typing.active);
    const state = () => game(page, () => {
      const { ctx, playerControl } = window.voxelPolo;
      const p = ctx.player;
      return { typing: ctx.typing.active, claimed: p.claiming?.claimedBy === p, shield: p.shield, beacon: !!playerControl.beacon };
    });
    const before = await state();
    check(before.typing && before.claimed && before.shield && before.beacon, `typing the word of a beacon (${JSON.stringify(before)})`);
    await game(page, () => {
      const { ctx } = window.voxelPolo;
      ctx.events.emit('goal', { team: ctx.match.teams[1], scorer: null, points: 1 });
    });
    const after = await state();
    check(JSON.stringify(after) === JSON.stringify(before), `still typing it after a goal (${JSON.stringify(after)})`);
  },

  /** The settings page: wide, a tile for every quality level, what the picked one does, a picture of every time of day. */
  async settingsPage(page) {
    await clickMode(page, 'settings');
    check(await page.locator('#menu .menu').evaluate((n) => n.classList.contains('is-wide')), 'the settings spread out');
    const quality = page.locator('.settings__tiles--quality .choice');
    check((await quality.count()) === CONFIG.quality.levels.length + 1, 'Auto and every level');
    await quality.nth(1).click();
    check((await game(page, () => window.voxelPolo.settings.quality)) === CONFIG.quality.levels[0].id, 'the lowest level picked');
    const scale = String(Math.round(CONFIG.quality.levels[0].renderScale * 100));
    check((await page.textContent('.settings__chips')).includes(scale), `what it does: resolution ${scale} %`);
    check((await page.locator('.settings__tiles--sky .choice').count()) === Object.keys(CONFIG.daylight.modes).length, 'every time of day');
    await page.screenshot({ path: join(OUT, 'e2e-settings.png') });
  },

  /** Another language in the pause of a SOLO match: every text in it at once, no reload, the same match goes on. */
  async languageWithoutReload(page) {
    await playSolo(page);
    const before = await game(page, () => ({ origin: performance.timeOrigin }));
    await pauseByEsc(page);
    const other = CONFIG.locale.available.find((id) => id !== CONFIG.locale.default);
    await page.locator('.settings__tiles--language .choice').nth(CONFIG.locale.available.indexOf(other)).click();
    const now = await game(page, () => ({ origin: performance.timeOrigin, lang: document.documentElement.lang, resume: document.querySelector('[data-resume]').textContent }));
    check(now.origin === before.origin, 'no reload');
    check(now.lang === other, `the page speaks ${now.lang}`);
    check(now.resume !== CONFIG.ui.pause.resume, `the pause too (${now.resume})`);
    await page.click('[data-resume]');
    await waitForUi(page, 'playing');
    check((await game(page, () => window.voxelPolo.sim.phase)) === 'play', 'the same match goes on');
    await pauseByEsc(page);
    await page.locator('.settings__tiles--language .choice').nth(CONFIG.locale.available.indexOf(CONFIG.locale.default)).click();
    check((await page.textContent('[data-resume]')) === CONFIG.ui.pause.resume, 'and back');
  },

  /** The secret code typed on the SOLO page flies you round the city of the arena picked. */
  async secretFromSolo(page) {
    await clickMode(page, 'solo');
    await pickArena(page, 'krakow');
    await page.keyboard.type(CONFIG.ui.flyCode);
    await waitForUi(page, 'playing');
    check((await game(page, () => window.voxelPolo.sim.phase)) === 'roam', 'just flying over Kraków');
  },

  /** Hit by a missile the player hangs off the scooter; typing the word gets him back into the saddle at once. */
  async climbBack(page) {
    await playSolo(page);
    await game(page, () => {
      const p = window.voxelPolo.ctx.player;
      p.staggerBy(p.right.clone());
    });
    await page.waitForFunction(() => window.voxelPolo.ctx.typing.active && window.voxelPolo.ctx.typing.kind === 'climb');
    check(await page.isVisible('[data-typing]'), 'the word to type');
    const word = await game(page, () => window.voxelPolo.ctx.typing.word);
    await page.keyboard.type(word);
    await page.waitForFunction(() => !window.voxelPolo.ctx.player.stagger);
    check(await game(page, () => window.voxelPolo.ctx.player.controllable), 'back in the saddle, in control');
  },

  /** The end screen of the Colosseum: a flight over Rome. */
  async flyOverRome(page) {
    await flyAround(page, 'colosseum');
  },

  /** The end screen of the Tauron Arena: a flight over Kraków. */
  async flyOverKrakow(page) {
    await flyAround(page, 'krakow');
  },
};

const online = {
  /**
   * The LAN lobby with two pages: the first hosts, both take places, the host starts; each sees the other's name, skin
   * and parts; the second leaves to a bot; at the end the host goes back to the lobby.
   */
  async lanTwoPages(page, browser, server) {
    await clickMode(page, 'lan');
    await page.waitForFunction(() => window.voxelPolo.isHost);
    await rename(page, 'First');
    const second = await openGame(browser, server.url);
    try {
      await equip(second.page);
      await clickMode(second.page, 'lan');
      await rename(second.page, 'Second');
      await page.waitForFunction(() => window.voxelPolo.lobby?.players.length === 2);
      check(!(await game(second.page, () => window.voxelPolo.isHost)), 'the second page is a guest');
      check(await second.page.isHidden('[data-lan-start]') && await second.page.isVisible('[data-lan-status]'), 'a guest sees what the host set');
      await page.locator('.lan__team').nth(0).locator('.lan__slot').first().click();
      await second.page.locator('.lan__team').nth(1).locator('.lan__slot').first().click();
      await page.waitForFunction(() => window.voxelPolo.lobby.players.every((p) => p.slot));
      await page.screenshot({ path: join(OUT, 'e2e-lan-lobby.png') });
      await page.click('[data-lan-start]');
      await Promise.all([waitForUi(page, 'playing'), waitForUi(second.page, 'playing')]);
      check(await game(page, () => window.voxelPolo.inNetMatch && window.voxelPolo.mode === 'lan'), 'a match of the server');
      await seesSecond(page);
      await page.screenshot({ path: join(OUT, 'e2e-lan-match.png') });
      await secondLeaves(page, second.page);
      check(await game(second.page, () => window.voxelPolo.menus.mode === 'lan' && window.voxelPolo.lobby?.running), 'the second page is back in the lobby');
      check(second.errors.length === 0, `second page errors: ${second.errors.join(' | ')}`);
    } finally {
      await second.page.close();
    }
    server.hub.lan.run.host.ctx.match.finish('target');
    await waitForUi(page, 'over');
    check((await page.textContent('[data-again]')) === CONFIG.ui.end.backToLobby && await page.isHidden('[data-change]'), 'LAN: back to the lobby');
    await page.waitForFunction(() => !window.voxelPolo.inNetMatch); // the server's `end`
    await page.click('[data-again]');
    await waitForUi(page, 'menu');
    check(await game(page, () => window.voxelPolo.menus.mode === 'lan' && !window.voxelPolo.lobby?.running), 'the lobby, ready for the next match');
  },

  /**
   * An ONLINE quick match: two pages find one line-up of the arena, both ready cuts the countdown, the match; each
   * sees the other; the second leaves to a bot; after the end Play again looks for the next line-up.
   */
  async quickMatch(page, browser, server) {
    const find = async (p, name) => {
      await clickMode(p, 'online');
      await rename(p, name);
      await p.waitForSelector('[data-quick-find]:not([disabled])');
      await p.click('[data-quick-find]');
      await p.waitForFunction(() => window.voxelPolo.menus.mySeat());
    };
    await find(page, 'First');
    const second = await openGame(browser, server.url);
    try {
      await equip(second.page);
      await find(second.page, 'Second');
      await page.waitForFunction(() => window.voxelPolo.quick?.seats.length === 2);
      await page.screenshot({ path: join(OUT, 'e2e-quick-lineup.png') });
      await page.click('[data-quick-ready]');
      await second.page.click('[data-quick-ready]');
      await Promise.all([waitForUi(page, 'playing'), waitForUi(second.page, 'playing')]);
      check(await game(page, () => window.voxelPolo.inNetMatch && window.voxelPolo.mode === 'online'), 'a match of the server');
      await seesSecond(page);
      await secondLeaves(page, second.page);
      check(second.errors.length === 0, `second page errors: ${second.errors.join(' | ')}`);
    } finally {
      await second.page.close();
    }
    server.hub.quick.list[0].run.host.ctx.match.finish('target');
    await waitForUi(page, 'over');
    check((await page.textContent('[data-change]')) === CONFIG.ui.end.changeArena, 'ONLINE: another arena');
    await page.waitForFunction(() => !window.voxelPolo.inNetMatch); // the server's `end`
    await page.click('[data-again]');
    await page.waitForFunction(() => window.voxelPolo.quick?.phase === 'GATHERING' && window.voxelPolo.menus.mySeat());
  },
};

const server = ON_SERVER ? await startGameServer() : openFromDisk();
const ONLY = process.env.E2E_ONLY?.split(',');
const scenarios = Object.fromEntries(Object.entries(ON_SERVER ? online : offline).filter(([name]) => !ONLY || ONLY.includes(name)));
const browser = await launch();
let failed = 0;
for (const [name, run] of Object.entries(scenarios)) {
  const { page, errors } = await openGame(browser, server.url);
  try {
    await run(page, browser, server);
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
console.log(`${ON_SERVER ? 'server' : 'offline'}: ${Object.keys(scenarios).length - failed} passed, ${failed} failed · screenshots in ${OUT}`);
process.exit(failed ? 1 : 0);
