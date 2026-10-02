import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { wrapAngle } from '../core/math.js';
import { Minimap } from './Minimap.js';
import { CityMap } from './CityMap.js';
import { pixelIcon } from './icons.js';
import { isMatchRole, kitOf } from '../rules/kits.js';
import { clock, el, fmt, hintKeys, keysFor, teamName } from './text.js';

const UI = CONFIG.ui;
const TX = UI.texts;
const ACT = UI.actions;
const G = CONFIG.ground;
const MS = CONFIG.missiles;
const KM = 1000;                 // metres: the distance to the arena reads in kilometres from here on…
const ROUND_M = 10;              // …and closer, in steps of this many metres
const v = new THREE.Vector3();
const toItem = new THREE.Vector3();
const camDir = new THREE.Vector3();

/** In-flight overlay: score, meters, hints, typing and aiming panels, indicators, feed and banners. */
export class Hud {
  constructor(root, ctx, playerController) {
    this.ctx = ctx;
    this.pc = playerController;
    const $ = (s) => root.querySelector(s);
    this.el = {
      hud: $('#hud'),
      slots: [...root.querySelectorAll('[data-team-slot]')],
      clock: $('[data-clock]'),
      role: $('[data-rolecard]'),
      feed: $('[data-feed]'),
      banner: $('[data-banner]'),
      popups: $('[data-popups]'),
      grade: $('[data-grade]'),
      hints: $('[data-hints]'),
      charge: $('[data-charge]'),
      chargeFill: $('[data-charge] .meter__fill'),
      boost: $('[data-boost]'),
      boostFill: $('[data-boost] .meter__fill'),
      slowed: $('[data-slowed]'),
      cruise: $('[data-cruise]'),
      power: $('[data-power]'),
      powerFill: $('[data-power] .gauge__fill'),
      powerValue: $('[data-power-value]'),
      vignette: $('[data-vignette]'),
      indicators: $('[data-indicators]'),
      typing: $('[data-typing]'),
      typingLabel: $('[data-typing-label]'),
      typingWord: $('[data-typing-word]'),
      typingTimer: $('[data-typing-timer]'),
      aim: $('[data-aim]'),
      aimTimer: $('[data-aim-timer]'),
      aimTarget: $('[data-aim-target]'),
      lockHint: $('[data-lockhint]'),
      outside: $('[data-outside]'),
      pullUp: $('[data-pullup]'),
      reticle: $('[data-reticle]'),
      reticleLabel: $('[data-reticle-label]'),
      look: $('[data-look]'),
      compass: $('[data-compass]'),
      compassArrow: $('[data-compass-arrow]'),
      compassText: $('[data-compass-text]'),
      place: $('[data-place]'),
      prompt: $('[data-prompt]'),
      phone: $('[data-phone]'),
      restriction: $('[data-restriction]'),
      challenge: $('[data-challenge]'),
      restrictionText: $('[data-restriction-text]'),
      restrictionHint: $('[data-restriction-hint]'),
      phoneCount: $('[data-phone-count]'),
    };
    this.el.phone.querySelector('[data-phone-icon]').innerHTML = pixelIcon('phone', 24);
    this.el.restriction.querySelector('[data-restriction-icon]').innerHTML = pixelIcon('lock', 20);
    this.el.look.textContent = TX.look;
    this.minimap = new Minimap($('[data-minimap]'), ctx);
    this.cityMap = new CityMap($('[data-citymap]'), ctx);
    this.markers = new Map();
    this.hintTimer = 0;
    this.lastHints = '';
    this.joystickNoteLeft = 8;
    this.frame = 0;
    this.bindEvents();
  }

  get visible() {
    return !this.el.hud.hidden;
  }

  show() {
    this.el.hud.hidden = false;
  }

  hide() {
    this.el.hud.hidden = true;
    this.ctx.input.surface.classList.remove('is-joystick');
    this.el.typing.hidden = true;
    this.el.aim.hidden = true;
  }

  /** Called when a match is built: team names, colours and the player's role card. */
  setup() {
    const p = this.ctx.player;
    this.ctx.pitch.teams.forEach((id, i) => {
      const slot = this.el.slots[i];
      if (!slot) return;
      slot.style.setProperty('--team', CONFIG.teams[id].color);
      slot.querySelector('.scoreboard__name').textContent = teamName(id);
      slot.querySelector('.swatch').innerHTML = pixelIcon(CONFIG.teams[id].crest, 14);
      slot.classList.toggle('is-mine', p?.team === id);
    });
    this.el.feed.replaceChildren();
    this.el.popups.replaceChildren();
    this.el.banner.className = 'banner';
    this.el.grade.className = 'grade';
    this.el.typing.hidden = true;
    this.el.aim.hidden = true;
    this.joystickNoteLeft = 8;
    this.markers.forEach((m) => m.remove());
    this.markers.clear();
    this.roleCard();
  }

  /** The player's role card (a match only: the city has no roles); a gunner's shows the missiles on his rails. */
  roleCard() {
    const p = this.ctx.player;
    this.ammo = null;
    this.el.role.hidden = !p || !isMatchRole(p.role);
    if (this.el.role.hidden) return;
    const role = CONFIG.roles[p.role];
    const kit = kitOf(p.team, p.role);
    this.el.role.style.setProperty('--team', kit.color);
    this.el.role.innerHTML = `${pixelIcon(role.icon, 28)}<div><div class="rolecard__name"></div><div class="rolecard__team"></div></div>`;
    this.el.role.querySelector('.rolecard__name').textContent = `${role.name} · #${p.number}`;
    this.el.role.querySelector('.rolecard__team').textContent = teamName(p.team);
    if (!role.missiles) return;
    this.ammo = Array.from({ length: MS.max }, () => el('span', { class: 'rolecard__missile' }));
    this.el.role.append(el('div', { class: 'rolecard__ammo' }, ...this.ammo));
  }

  bindEvents() {
    const { events } = this.ctx;
    const mine = (r) => r && r === this.ctx.player;
    const E = this.el;

    events.on('typing:start', ({ word, kind, label }) => {
      E.typing.hidden = false;
      E.typing.dataset.kind = kind;
      E.typingWord.classList.remove('is-error');
      const template = { shot: TX.typeShot, load: TX.typeLoad }[kind] ?? TX.typePass;
      E.typingLabel.textContent = fmt(template, { name: label });
      E.typingWord.replaceChildren(...[...word].map((ch, i) => el('span', { class: i === 0 ? 'is-next' : '' }, ch)));
    });
    events.on('typing:key', ({ index, correct }) => {
      const letters = E.typingWord.children;
      if (correct) {
        letters[index - 1]?.classList.replace('is-next', 'is-done');
        letters[index]?.classList.add('is-next');
      } else {
        this.restartAnimation(E.typingWord, 'is-error');
      }
    });
    events.on('typing:end', ({ grade, quality, reason, kind }) => {
      E.typing.hidden = true;
      if (kind === 'load') return; // the loaded missile (or the lost beacon) tells the story
      this.grade(grade, reason !== 'done' ? 'bad' : quality >= 0.7 ? 'good' : quality >= 0.45 ? 'ok' : 'bad');
    });
    events.on('typing:cancel', () => (E.typing.hidden = true));
    events.on('aim:open', () => (E.aim.hidden = false));
    events.on('aim:close', () => (E.aim.hidden = true));
    events.on('typed:resolve', ({ rider, quality }) => {
      if (!mine(rider)) return;
      const label = CONFIG.typing.grades.find((g) => quality >= g.min)?.label ?? '';
      this.grade(label, quality >= 0.7 ? 'good' : quality >= 0.45 ? 'ok' : 'bad');
    });

    events.on('trick', ({ rider, label, combo }) => mine(rider) && this.popup(combo > 1 ? `${label} ×${combo}` : label));
    events.on('missile:load', ({ rider, success, quality }) => {
      if (!mine(rider)) return;
      if (!success) this.banner(TX.beaconLost, 'danger');
      else this.popup(fmt(TX.loaded, { grade: CONFIG.typing.grades.find((g) => quality >= g.min)?.label ?? '' }));
    });
    events.on('notice', ({ text }) => {
      if (![...E.popups.children].some((n) => n.textContent === text)) this.popup(text, 'notice');
    });
    events.on('rider:unbenched', ({ rider }) => mine(rider) && this.popup(TX.benched));
    events.on('drift:turbo', ({ rider }) => mine(rider) && this.popup(TX.turbo));
    events.on('kickoff', ({ rider, kind }) => mine(rider) && this.popup({ perfect: TX.rocket, good: TX.goodStart, stall: TX.stall }[kind] ?? ''));
    events.on('warden:autopass', ({ rider }) => mine(rider) && this.popup(TX.autoPass));
    events.on('goal', ({ team, scorer, points, label }) => {
      this.banner(label ?? TX.goal, team);
      this.feed(fmt(TX.goalFeed, { points, name: scorer ? scorer.name : teamName(team), team: teamName(team) }), team);
    });
    events.on('goal:denied', () => this.banner(TX.denied, 'danger'));
    events.on('penalty:start', ({ team, shooter, keeper }) => {
      this.banner(TX.penalty, team);
      this.feed(fmt(TX.penaltyFeed, { name: shooter.name, keeper: keeper?.name ?? '', team: teamName(team) }), team);
    });
    events.on('penalty:go', ({ team }) => this.banner(TX.penaltyGo, team));
    events.on('penalty:end', ({ result, keeper }) => {
      if (result === 'saved') this.banner(TX.saved, keeper?.team ?? 'danger');
      else if (result !== 'goal') this.banner(TX.missed, 'danger');
    });
    events.on('catch', ({ rider, from, kind }) => {
      if (kind === 'pass' && (mine(rider) || mine(from))) this.feed(fmt(TX.pass, { name: from.name }), rider.team);
      if (kind === 'intercept') this.feed(fmt(TX.intercept, { name: rider.name }), rider.team);
    });
    events.on('knock', ({ rider }) => this.feed(fmt(TX.knock, { name: rider.name }), rider.team));
    events.on('missile:hit', ({ rider, by, hadComet }) => {
      if (mine(rider) || mine(by) || hadComet) this.feed(fmt(TX.missileHit, { name: rider.name }), by?.team ?? null);
    });
    events.on('rider:fell', ({ rider }) => this.feed(fmt(TX.fell, { name: rider.name }), null));
    events.on('foul', ({ fouler, victim }) => {
      this.banner(TX.foul, 'danger');
      this.feed(fmt(TX.foulFeed, { name: fouler.name, team: teamName(victim.team) }), victim.team);
    });
    events.on('match:over', ({ winner, reason }) => {
      const text = reason === 'target' ? fmt(TX.targetReached, { team: teamName(winner), points: CONFIG.match.targetScore }) : TX.timeUp;
      this.banner(text, winner ?? '');
    });
  }

  restartAnimation(node, cls) {
    node.classList.remove(cls);
    void node.offsetWidth; // reflow so the CSS animation plays again
    node.classList.add(cls);
  }

  /** Unpaid taxes in free flight: the boost greys out with a lock, slower flight is said, the way to pay is shown. */
  updateRestriction(limits) {
    const E = this.el;
    const R = UI.restriction;
    const text = limits?.noBoost ? R.noBoost : limits && limits.speed < 1 ? R.slowed : '';
    E.boost.classList.toggle('is-locked', !!limits?.noBoost);
    if (text === this.shownRestriction) return;
    this.shownRestriction = text;
    E.restriction.hidden = !text;
    E.restrictionText.textContent = text;
    E.restrictionHint.textContent = fmt(R.toTaxes, { key: keysFor('phone') });
    E.boost.title = limits?.noBoost ? R.noBoost : '';
  }

  /** A challenge in progress: its name, the clock, the rings passed, the countdown before it starts. */
  challenge(run) {
    const E = this.el;
    const shown = run ? `${run.label}|${run.time}|${run.rings}|${run.countdown}` : '';
    if (shown === this.shownChallenge) return;
    this.shownChallenge = shown;
    E.challenge.hidden = !run;
    if (!run) return;
    E.challenge.replaceChildren(el('strong', {}, run.label), el('span', { class: 'challenge__time' }, run.time), el('span', {}, run.rings),
      run.countdown ? el('span', { class: 'challenge__count' }, String(run.countdown)) : null);
  }

  /** The phone in the corner while flying over the city: its key and what is new in it. */
  phoneShown(shown) {
    if (this.el.phone.hidden === !shown) return;
    this.el.phone.hidden = !shown;
    this.el.phone.querySelector('[data-phone-key]').textContent = keysFor('phone');
  }

  phoneBadge(count) {
    this.el.phoneCount.hidden = !count;
    this.el.phoneCount.textContent = String(count);
  }

  /** The place of the city in front of you: Enter goes in (or slow down first). */
  prompt(poi, tooFast) {
    const E = this.el;
    const T = UI.poi;
    const text = !poi ? '' : tooFast ? T.tooFast : fmt(T.prompt, { key: keysFor('interact'), verb: T.verbs[poi.kind] ?? '' });
    const shown = poi ? `${text}|${poi.label}` : '';
    if (shown === this.shownPrompt) return;
    this.shownPrompt = shown;
    E.prompt.hidden = !poi;
    if (!poi) return;
    E.prompt.classList.toggle('is-waiting', tooFast);
    E.prompt.replaceChildren(el('strong', {}, poi.label), el('span', {}, text));
  }

  /** Big centre text. `tone` is a team id or 'danger'. */
  banner(text, tone = '') {
    const color = CONFIG.teams[tone]?.color ?? (tone === 'danger' ? CONFIG.palette.danger : null);
    if (color) this.el.banner.style.setProperty('--tone', color);
    else this.el.banner.style.removeProperty('--tone');
    this.el.banner.textContent = text;
    this.restartAnimation(this.el.banner, 'is-shown');
  }

  grade(text, quality) {
    this.el.grade.textContent = text;
    this.el.grade.dataset.quality = quality;
    this.restartAnimation(this.el.grade, 'is-shown');
  }

  popup(text, kind = '') {
    const node = el('div', { class: kind ? `popup popup--${kind}` : 'popup' }, text);
    this.el.popups.append(node);
    setTimeout(() => node.remove(), (kind ? UI.popupLongLife : UI.popupLife) * 1000);
  }

  feed(text, teamId) {
    const item = el('li', { class: 'feed__item' }, text);
    if (teamId && CONFIG.teams[teamId]) item.style.setProperty('--team', CONFIG.teams[teamId].color);
    this.el.feed.prepend(item);
    while (this.el.feed.children.length > UI.feedLength) this.el.feed.lastChild.remove();
    setTimeout(() => item.classList.add('is-leaving'), UI.feedLife * 1000);
    setTimeout(() => item.remove(), (UI.feedLife + UI.feedFade) * 1000);
  }

  kickoff() {
    const p = this.ctx.player;
    const other = p && this.ctx.pitch.otherTeam(p.team);
    if (!p) return;
    this.feed(fmt(TX.firstTo, { points: CONFIG.match.targetScore }), null);
    this.feed(fmt(TX.kickoffAttack, { other: teamName(other) }), other);
  }

  update(dt, { locked, playing, power, phase }) {
    if (!this.visible) return;
    const { ctx } = this;
    const p = ctx.player;
    const E = this.el;
    this.frame++;

    const roam = phase === 'roam';
    E.hud.classList.toggle('is-roam', roam);
    E.compass.hidden = !roam || !p;
    E.place.hidden = !roam || !p;
    if (roam && p) this.updateRoam(p);
    const m = ctx.match;
    ctx.pitch.teams.forEach((id, i) => {
      const pts = E.slots[i]?.querySelector('.scoreboard__pts');
      const score = String(m.score[id] ?? 0);
      if (pts && pts.textContent !== score) pts.textContent = score;
    });
    const cap = CONFIG.match.maxMinutes * 60;
    const time = clock(cap > 0 ? cap - m.clock : m.clock); // counts down to a time cap, otherwise up
    if (E.clock.textContent !== time) E.clock.textContent = time;
    if (!p) return;

    E.boostFill.style.width = `${Math.round(p.boost * 100)}%`;
    E.boost.classList.toggle('is-active', p.boosting || p.turbo.time > 0);
    E.slowed.hidden = p.slow.time <= 0;
    const cruise = this.pc.cruise && p.mode === 'fly' ? fmt(UI.hud.cruise, { key: keysFor('cruise') }) : '';
    E.cruise.hidden = !cruise;
    if (cruise && E.cruise.textContent !== cruise) E.cruise.textContent = cruise;
    this.updateRestriction(p.limits);
    this.ammo?.forEach((pip, i) => pip.classList.toggle('is-loaded', i < p.ammo.length));
    const charge = this.pc.chargeLevel;
    E.charge.hidden = charge <= 0;
    E.chargeFill.style.width = `${Math.round(charge * 100)}%`;
    if (ctx.typing.active) E.typingTimer.style.width = `${Math.round(ctx.typing.timeLeft01 * 100)}%`;

    // Typed power: a gauge shown while aiming and a moment after.
    E.power.hidden = power.time <= 0;
    if (power.time > 0) {
      E.powerFill.style.height = `${Math.round(power.value * 100)}%`;
      E.powerValue.textContent = `${Math.round(power.value * 100)}`;
    }
    if (ctx.aim.active) {
      E.aimTimer.style.width = `${Math.round(ctx.aim.timeLeft01 * 100)}%`;
      const name = ctx.aim.highlight?.name ?? '';
      if (E.aimTarget.textContent !== name) E.aimTarget.textContent = name;
    }

    this.hintTimer -= dt;
    if (this.hintTimer <= 0) {
      this.hintTimer = 0.15;
      const keys = hintKeys();
      const lines = this.pc.hints(phase).map((h) => fmt(UI.hints[h.key] ?? '', { ...keys, ...h.vars }));
      const joined = lines.join('|');
      if (joined !== this.lastHints) {
        this.lastHints = joined;
        E.hints.replaceChildren(...lines.map((l) => el('div', { class: 'hints__line' }, l)));
      }
    }

    E.vignette.style.opacity = (ctx.danger ?? 0).toFixed(2);
    // "Click to lock" stays until you do; the joystick note only explains itself for a few seconds.
    const joystick = ctx.input.lockFailed;
    if (joystick && playing) this.joystickNoteLeft -= dt;
    E.lockHint.hidden = locked || !playing || (joystick && this.joystickNoteLeft <= 0);
    if (!E.lockHint.hidden) {
      const note = ctx.input.lockFailed ? TX.joystickNote : TX.lockPrompt;
      if (E.lockHint.textContent !== note) E.lockHint.textContent = note;
    }
    const city = ctx.pitch.region?.cfg.roam.city;
    const edge = p.mode === 'fly' && (p.edge === 'wall' ? TX.outside : p.edge === 'edge' ? fmt(TX.mapEdge, { city }) : p.atHalfLine ? TX.halfLine : '');
    E.outside.hidden = !edge;
    if (edge && E.outside.textContent !== edge) E.outside.textContent = edge;
    const height = p.pos.y - ctx.pitch.groundAt(p.pos) - CONFIG.flight.minAltitude;
    const secondsToGround = p.vel.y < 0 ? height / -p.vel.y : Infinity;
    E.pullUp.hidden = !(p.mode === 'fly' && height < G.warnAltitude && -p.vel.y > G.crashSpeed * G.warnShare && secondsToGround < G.warnTime);
    this.updateReticle(charge);
    this.updateIndicators();
    if (this.frame % 2 === 0) (roam ? this.cityMap : this.minimap).draw();
  }

  /** Free flight: an arrow at the top points the way to the arena, and the name of the place you fly over. */
  updateRoam(p) {
    const E = this.el;
    const region = this.ctx.pitch.region;
    const R = region.cfg.roam;
    this.ctx.camera.getWorldDirection(camDir);
    const toArena = Math.atan2(-this.ctx.camera.position.x, -this.ctx.camera.position.z);
    const turn = wrapAngle(toArena - Math.atan2(camDir.x, camDir.z));
    E.compassArrow.style.transform = `rotate(${-turn}rad)`;
    const d = Math.hypot(p.pos.x, p.pos.z);
    const distance = d < KM ? fmt(TX.metres, { n: Math.round(d / ROUND_M) * ROUND_M }) : fmt(TX.kilometres, { n: (d / KM).toFixed(1) });
    const text = fmt(TX.compass, { name: R.arenaLabel, distance });
    if (E.compassText.textContent !== text) E.compassText.textContent = text;
    let place = '';
    let best = R.labelRadius;
    for (const l of region.labels) {
      const dl = Math.hypot(l.x - p.pos.x, l.z - p.pos.z);
      if (dl < best) {
        best = dl;
        place = l.name;
      }
    }
    E.place.hidden = !place;
    if (place && E.place.textContent !== place) E.place.textContent = place;
  }

  /** Crosshair: follows the cursor when it steers like a joystick, says what the left button does. */
  updateReticle(charge) {
    const { ctx } = this;
    const E = this.el;
    const input = ctx.input;
    const free = input.joystickActive && input.mouse.inside;
    E.reticle.classList.toggle('is-free', free);
    E.reticle.style.left = free ? `${input.mouse.px}px` : '';
    E.reticle.style.top = free ? `${input.mouse.py}px` : '';
    input.surface.classList.toggle('is-joystick', free);
    E.reticle.classList.toggle('is-charging', charge > 0);
    E.reticle.classList.toggle('is-aiming', ctx.aim.active);
    const looking = this.pc.cam.freeLooking && ctx.player.mode === 'fly';
    E.reticle.classList.toggle('is-looking', looking);
    E.look.hidden = !looking;

    const plan = ctx.player.mode === 'fly' ? this.pc.primary : null;
    const text = plan ? fmt(ACT[plan.side ? 'ramSide' : plan.kind] ?? '', { name: plan.target?.name ?? '' }) : '';
    E.reticleLabel.hidden = !text;
    if (text && E.reticleLabel.textContent !== text) E.reticleLabel.textContent = text;
    const kind = plan?.idle ? 'idle' : plan?.kind ?? '';
    if (E.reticleLabel.dataset.kind !== kind) E.reticleLabel.dataset.kind = kind;
  }

  /** Markers over important objects on screen, arrows at the edge for those off screen. */
  updateIndicators() {
    const { ctx } = this;
    const p = ctx.player;
    const cam = ctx.camera;
    const items = [];
    if (p.mode === 'walk' || p.mode === 'down') items.push({ id: 'scooter', pos: v.copy(p.scooterPos).setY(p.scooterPos.y + G.standHeight).clone() });
    else {
      if (!p.hasComet && !ctx.comet.dead) items.push({ id: 'comet', pos: ctx.comet.pos });
      if (p.hasComet) items.push({ id: 'goal', pos: ctx.pitch.attackedGoal(p.team) });
      // A gunner sees every beacon; a rival missile closing in on you gets an arrow at the edge of the screen.
      if (p.roleCfg.missiles) for (const b of ctx.beacons) if (b.free) items.push({ id: `beacon${b.index}`, pos: b.pos });
      for (const m of ctx.missiles) {
        if (m.team !== p.team && m.pos.distanceTo(p.pos) < UI.missileMark) items.push({ id: `missile${m.id}`, pos: m.pos, edgeOnly: true });
      }
      if (ctx.aim.active) {
        ctx.aim.candidates.forEach((c, i) => items.push({ id: `aim${i}`, pos: c.pos, onlyOnScreen: true, cls: c === ctx.aim.highlight ? 'is-picked' : '' }));
      }
      const plan = this.pc.primary;
      if (plan?.kind === 'ram') items.push({ id: 'ram', pos: plan.target.pos, onlyOnScreen: true });
      if (plan?.kind === 'fire') items.push({ id: 'lock', pos: plan.target.pos, onlyOnScreen: true });
    }

    const w = this.el.hud.clientWidth;
    const h = this.el.hud.clientHeight;
    cam.getWorldDirection(camDir);
    const seen = new Set();
    for (const item of items) {
      seen.add(item.id);
      let node = this.markers.get(item.id);
      if (!node) {
        node = el('div', { class: `indicator indicator--${item.id.replace(/\d+$/, '')}` });
        this.el.indicators.append(node);
        this.markers.set(item.id, node);
      }
      node.classList.toggle('is-picked', item.cls === 'is-picked');
      const behind = toItem.subVectors(item.pos, cam.position).dot(camDir) < 0;
      v.copy(item.pos).project(cam);
      let x = behind ? -v.x : v.x;
      let y = behind ? -v.y : v.y;
      const onScreen = !behind && Math.abs(x) < 0.92 && Math.abs(y) < 0.86;
      if (onScreen) {
        node.hidden = !!item.edgeOnly;
        node.classList.remove('is-edge');
        node.style.transform = `translate(${((x + 1) / 2) * w}px, ${((1 - y) / 2) * h}px)`;
        continue;
      }
      if (item.onlyOnScreen) {
        node.hidden = true;
        continue;
      }
      if (Math.abs(x) < 0.01 && Math.abs(y) < 0.01) y = -1;
      const k = 1 / Math.max(Math.abs(x) / 0.9, Math.abs(y) / 0.8);
      x *= k;
      y *= k;
      node.hidden = false;
      node.classList.add('is-edge');
      node.style.transform = `translate(${((x + 1) / 2) * w}px, ${((1 - y) / 2) * h}px) rotate(${Math.atan2(-y, x)}rad)`;
    }
    for (const [id, node] of this.markers) if (!seen.has(id)) node.hidden = true;
  }
}
