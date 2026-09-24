import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { TEAM_IDS, otherTeam } from '../world/Pitch.js';
import { Minimap } from './Minimap.js';
import { pixelIcon } from './icons.js';
import { clock, el, fmt, hintKeys, teamName } from './text.js';

const UI = CONFIG.ui;
const TX = UI.texts;
const v = new THREE.Vector3();
const toItem = new THREE.Vector3();
const camDir = new THREE.Vector3();

/** In-flight overlay: score, meters, hints, typing panel, indicators, feed and banners. */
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
      vignette: $('[data-vignette]'),
      indicators: $('[data-indicators]'),
      typing: $('[data-typing]'),
      typingLabel: $('[data-typing-label]'),
      typingWord: $('[data-typing-word]'),
      typingTimer: $('[data-typing-timer]'),
      lockHint: $('[data-lockhint]'),
      outside: $('[data-outside]'),
      reticle: $('[data-reticle]'),
    };
    this.minimap = new Minimap($('[data-minimap]'), ctx);
    this.markers = new Map();
    this.hintTimer = 0;
    this.lastHints = '';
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
    this.el.typing.hidden = true;
  }

  /** Called when a match is built: team names, colours and the player's role card. */
  setup() {
    const p = this.ctx.player;
    TEAM_IDS.forEach((id, i) => {
      const slot = this.el.slots[i];
      if (!slot) return;
      slot.style.setProperty('--team', CONFIG.teams[id].color);
      slot.querySelector('.scoreboard__name').textContent = teamName(id);
      slot.classList.toggle('is-mine', p?.team === id);
    });
    this.el.feed.replaceChildren();
    this.el.popups.replaceChildren();
    this.el.banner.className = 'banner';
    this.el.grade.className = 'grade';
    this.el.typing.hidden = true;
    this.markers.forEach((m) => m.remove());
    this.markers.clear();
    if (!p) return;
    const role = CONFIG.roles[p.role];
    this.el.role.style.setProperty('--team', CONFIG.teams[p.team].color);
    this.el.role.innerHTML = `${pixelIcon(role.icon, 28)}<div><div class="rolecard__name"></div><div class="rolecard__team"></div></div>`;
    this.el.role.querySelector('.rolecard__name').textContent = role.name;
    this.el.role.querySelector('.rolecard__team').textContent = teamName(p.team);
  }

  bindEvents() {
    const { events } = this.ctx;
    const player = () => this.ctx.player;
    const mine = (r) => r && r === player();

    events.on('typing:start', ({ word, kind, label }) => {
      const E = this.el;
      E.typing.hidden = false;
      E.typing.dataset.kind = kind;
      const template = { shot: TX.typeShot, swat: TX.typeSwat }[kind] ?? TX.typePass;
      E.typingLabel.textContent = fmt(template, { name: label });
      E.typingWord.replaceChildren(...[...word].map((ch, i) => el('span', { class: i === 0 ? 'is-next' : '' }, ch)));
    });
    events.on('typing:key', ({ index, correct }) => {
      const letters = this.el.typingWord.children;
      if (correct) {
        letters[index - 1]?.classList.replace('is-next', 'is-done');
        letters[index]?.classList.add('is-next');
      } else {
        this.restartAnimation(this.el.typingWord, 'is-error');
      }
    });
    events.on('typing:end', ({ grade, quality, timedOut }) => {
      this.el.typing.hidden = true;
      this.el.grade.textContent = grade;
      this.el.grade.dataset.quality = timedOut ? 'bad' : quality >= 0.7 ? 'good' : quality >= 0.45 ? 'ok' : 'bad';
      this.restartAnimation(this.el.grade, 'is-shown');
    });
    events.on('typing:cancel', () => (this.el.typing.hidden = true));

    events.on('trick', ({ rider, label, combo }) => {
      if (!mine(rider)) return;
      this.popup(combo > 1 ? `${label} ×${combo}` : label);
    });
    events.on('goal', ({ team, scorer }) => {
      this.banner(TX.goal, team);
      this.feed(fmt(TX.goalFeed, { name: scorer ? scorer.name : teamName(team), team: teamName(team) }), team);
    });
    events.on('catch', ({ rider, from, kind }) => {
      if (kind === 'pass' && (mine(rider) || mine(from))) this.feed(fmt(TX.pass, { name: from.name }), rider.team);
      if (kind === 'intercept') this.feed(fmt(TX.intercept, { name: rider.name }), rider.team);
    });
    events.on('steal', ({ rider }) => this.feed(fmt(TX.steal, { name: rider.name }), rider.team));
    events.on('stung', ({ rider, by }) => {
      if (mine(rider) || mine(by)) this.feed(fmt(TX.stingerHit, { name: rider.name }), by?.team ?? null);
    });
    events.on('glint:spawn', () => {
      this.banner(TX.glintSpawn, 'glint');
      this.feed(TX.glintSpawn, null);
    });
    events.on('overtime', () => this.feed(TX.overtime, null));
    events.on('match:over', ({ catcher }) => this.banner(fmt(TX.glintCaught, { name: catcher.name }), 'glint'));
  }

  restartAnimation(node, cls) {
    node.classList.remove(cls);
    void node.offsetWidth; // reflow so the CSS animation plays again
    node.classList.add(cls);
  }

  /** Big centre text. `tone` is a team id or 'glint' to tint it. */
  banner(text, tone = '') {
    const color = CONFIG.teams[tone]?.color ?? (tone === 'glint' ? CONFIG.palette.glint : null);
    if (color) this.el.banner.style.setProperty('--tone', color);
    else this.el.banner.style.removeProperty('--tone');
    this.el.banner.textContent = text;
    this.restartAnimation(this.el.banner, 'is-shown');
  }

  popup(text) {
    const node = el('div', { class: 'popup' }, text);
    this.el.popups.append(node);
    setTimeout(() => node.remove(), 1200);
  }

  feed(text, teamId) {
    const item = el('li', { class: 'feed__item' }, text);
    if (teamId && CONFIG.teams[teamId]) item.style.setProperty('--team', CONFIG.teams[teamId].color);
    this.el.feed.prepend(item);
    while (this.el.feed.children.length > UI.feedLength) this.el.feed.lastChild.remove();
    setTimeout(() => item.classList.add('is-leaving'), UI.feedLife * 1000);
    setTimeout(() => item.remove(), UI.feedLife * 1000 + 400);
  }

  kickoff() {
    const p = this.ctx.player;
    if (p) this.feed(fmt(TX.kickoffAttack, { other: teamName(otherTeam(p.team)) }), otherTeam(p.team));
  }

  update(dt, { locked, playing }) {
    if (!this.visible) return;
    const { ctx } = this;
    const p = ctx.player;
    const E = this.el;
    this.frame++;

    const m = ctx.match;
    TEAM_IDS.forEach((id, i) => {
      const pts = E.slots[i]?.querySelector('.scoreboard__pts');
      if (pts && pts.textContent !== String(m.score[id])) pts.textContent = m.score[id];
    });
    const time = m.overtime ? `+${clock(m.clock - CONFIG.match.minutes * 60)}` : clock(m.timeLeft);
    if (E.clock.textContent !== time) E.clock.textContent = time;
    if (!p) return;

    E.boostFill.style.width = `${Math.round(p.boost * 100)}%`;
    E.boost.classList.toggle('is-active', p.boosting);
    const charge = this.pc.chargeLevel;
    E.charge.hidden = charge <= 0;
    E.chargeFill.style.width = `${Math.round(charge * 100)}%`;
    if (ctx.typing.active) E.typingTimer.style.width = `${Math.round(ctx.typing.timeLeft01 * 100)}%`;

    this.hintTimer -= dt;
    if (this.hintTimer <= 0) {
      this.hintTimer = 0.15;
      const keys = hintKeys();
      const lines = this.pc.hints().map((h) => fmt(UI.hints[h.key] ?? '', { ...keys, ...h.vars }));
      const joined = lines.join('|');
      if (joined !== this.lastHints) {
        this.lastHints = joined;
        E.hints.replaceChildren(...lines.map((l) => el('div', { class: 'hints__line' }, l)));
      }
    }

    E.vignette.style.opacity = (ctx.danger ?? 0).toFixed(2);
    E.lockHint.hidden = locked || !playing;
    if (!E.lockHint.hidden) {
      const note = ctx.input.lockFailed ? TX.joystickNote : TX.lockPrompt;
      if (E.lockHint.textContent !== note) E.lockHint.textContent = note;
    }
    E.outside.hidden = !p.outside;
    E.reticle.classList.toggle('is-charging', charge > 0);
    this.updateIndicators();
    if (this.frame % 2 === 0) this.minimap.draw(dt * 2);
  }

  /** Markers over important objects on screen, arrows at the edge for those off screen. */
  updateIndicators() {
    const { ctx } = this;
    const p = ctx.player;
    const cam = ctx.camera;
    const items = [];
    if (!p.hasComet && !ctx.comet.dead) items.push({ id: 'comet', pos: ctx.comet.pos });
    if (p.hasComet) items.push({ id: 'goal', pos: ctx.pitch.attackedGoal(p.team) });
    if (ctx.glint.visible && (p.role === 'tracker' || ctx.glint.pos.distanceTo(p.pos) < 25)) items.push({ id: 'glint', pos: ctx.glint.pos });
    for (const s of ctx.stingers) {
      const hunting = s.target === p || (s.launched && s.launchTeam !== p.team);
      if (hunting && s.pos.distanceTo(p.pos) < 40) items.push({ id: `stinger${s.index}`, pos: s.pos, edgeOnly: true });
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
      if (Math.abs(x) < 0.01 && Math.abs(y) < 0.01) y = -1;
      const k = 1 / Math.max(Math.abs(x) / 0.9, Math.abs(y) / 0.8);
      x *= k;
      y *= k;
      const angle = Math.atan2(-y, x);
      node.hidden = false;
      node.classList.add('is-edge');
      node.style.transform = `translate(${((x + 1) / 2) * w}px, ${((1 - y) / 2) * h}px) rotate(${angle}rad)`;
    }
    for (const [id, node] of this.markers) if (!seen.has(id)) node.hidden = true;
  }
}
