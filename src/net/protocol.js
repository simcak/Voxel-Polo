import { CONFIG } from '../config.js';

// Wire format shared by the server (Node) and the page. Plain JSON `{ t: MSG.X, ...payload }`, numbers rounded.
// Riders travel as flat arrays (see RIDER), everything that points at a rider or a missile uses ids, a beacon its index.

/**
 * Every message between the page and the server. Page → server: `hello` { name, skinId, gear, locale } (who flies, sent
 * again when the garage changes); the LAN lobby (`lan:join`, `lan:claim` { slot | null }, `lan:options` { options },
 * `lan:start`, `lan:leave`); the ONLINE line-up (`quick:join` { arena, role }, `quick:ready` { ready }, `quick:leave`);
 * in a match the own rider (`state` { r }), a ball command (`cmd` { name, payload }) and `leave` (a bot flies on).
 * Server → page: `welcome` { you, name }, `lobby` (LAN), `quick` (the ONLINE line-up), and the match: `start`
 * { setup, you }, `snap`, `roster` { riders } (who plays which rider now) and `end` { stats }.
 */
export const MSG = Object.freeze({
  HELLO: 'hello',
  LAN_JOIN: 'lan:join',
  LAN_CLAIM: 'lan:claim',
  LAN_OPTIONS: 'lan:options',
  LAN_START: 'lan:start',
  LAN_LEAVE: 'lan:leave',
  QUICK_JOIN: 'quick:join',
  QUICK_READY: 'quick:ready',
  QUICK_LEAVE: 'quick:leave',
  STATE: 'state',
  CMD: 'cmd',
  LEAVE: 'leave',
  WELCOME: 'welcome',
  LOBBY: 'lobby',
  QUICK: 'quick',
  START: 'start',
  SNAP: 'snap',
  ROSTER: 'roster',
  END: 'end',
});

/** What a rider does (packRider's mode). */
export const RIDER_MODES = Object.freeze(['fly', 'down', 'walk', 'mount', 'bench']);

/** An ONLINE line-up: nobody in it · people join and a countdown runs · its match is on. */
export const QUICK_PHASES = Object.freeze(['IDLE', 'GATHERING', 'RUNNING']);

export const NET = {
  path: CONFIG.server.wsPath,
  snapshotRate: 30,           // snapshots per second from the server
  stateRate: 30,              // own-rider updates per second from each player
  interpDelay: 0.1,           // seconds other riders are shown in the past (smooth motion)
  maxExtrapolate: 0.2,        // seconds balls are predicted ahead of the last snapshot
  clockWindow: 60,            // the last this many snapshots tell how far the server's clock runs ahead (Mirror)
};

const TRICKS = Object.keys(CONFIG.tricks.list);
const BEACON_STATES = ['hidden', 'free', 'claimed'];
export const r2 = (v) => Math.round(v * 100) / 100;
const vec = (v) => [r2(v.x), r2(v.y), r2(v.z)];

// ── Riders ────────────────────────────────────────────────────────────────
// [id, x,y,z, vx,vy,vz, yaw, pitch, speed, mode, flags, trick, trickT, drift, stun, recover, protected,
//  scooterX, scooterY, scooterZ, scooterYaw, modeTime, charge, animThrow, animCatch, animCheer, animSpin, ammo,
//  shove, reach, turnRate, invuln, boost, turbo, slow, slowFactor, stagger]
const FLAG = { boosting: 1, shield: 2, atHalfLine: 4, tumbling: 8 };

export function packRider(r) {
  const flags = (r.boosting ? FLAG.boosting : 0) | (r.shield ? FLAG.shield : 0) | (r.atHalfLine ? FLAG.atHalfLine : 0)
    | (r.tumbling ? FLAG.tumbling : 0);
  const trick = r.trick ? TRICKS.indexOf(r.trick.key ?? keyOf(r.trick.def)) + 1 : 0;
  const drift = r.drift.active ? r.drift.dir * (r.drift.stage + 1) : 0;
  return [
    r.id, ...vec(r.pos), ...vec(r.vel), r2(r.yaw), r2(r.pitch), r2(r.speed), RIDER_MODES.indexOf(r.mode), flags,
    trick, r2(r.trick?.t ?? 0), drift, r2(r.stun), r2(r.recover), r2(r.protectedTime),
    ...vec(r.scooterPos), r2(r.scooterYaw), r2(r.modeTime), r2(r.charge01),
    r2(r.anim.throw), r2(r.anim.catch), r2(r.anim.cheer), r2(r.anim.spin), r.ammo.length, r2(r.shoveTime), r2(r.reachTime),
    r2(r.turnRate), r2(r.invuln), r2(r.boost), r2(r.turbo.time), r2(r.slow.time), r2(r.slow.factor), r2(r.stagger),
  ];
}

/** Reads a packed rider into a plain object (the page and the server apply the parts they own). */
export function unpackRider(a) {
  let i = 0;
  const n = () => a[i++];
  const v3 = () => [n(), n(), n()];
  const o = { id: n(), pos: v3(), vel: v3(), yaw: n(), pitch: n(), speed: n(), mode: RIDER_MODES[n()] ?? 'fly' };
  const flags = n();
  o.boosting = !!(flags & FLAG.boosting);
  o.shield = !!(flags & FLAG.shield);
  o.atHalfLine = !!(flags & FLAG.atHalfLine);
  o.tumbling = !!(flags & FLAG.tumbling);
  const trick = n();
  o.trick = trick ? TRICKS[trick - 1] : null;
  o.trickT = n();
  const drift = n();
  o.drift = { active: drift !== 0, dir: Math.sign(drift), stage: Math.max(0, Math.abs(drift) - 1) };
  Object.assign(o, { stun: n(), recover: n(), protectedTime: n(), scooterPos: v3(), scooterYaw: n(), modeTime: n(), charge01: n() });
  o.anim = { throw: n(), catch: n(), cheer: n(), spin: n() };
  Object.assign(o, { ammo: n(), shoveTime: n(), reachTime: n(), turnRate: n(), invuln: n(), boost: n(), turbo: n(), slow: n(), slowFactor: n(), stagger: n() });
  return o;
}

function keyOf(def) {
  return TRICKS.find((k) => CONFIG.tricks.list[k] === def) ?? null;
}

// ── Balls ─────────────────────────────────────────────────────────────────
const idOf = (r) => (r ? r.id : -1);

/**
 * The Comet [pos, vel, holder, dead], the beacons [pos, state, claimer] and the missiles in the air
 * [id, pos, vel, team index, target].
 */
export function packBalls(ctx) {
  const { comet, beacons, missiles, pitch } = ctx;
  return {
    c: [...vec(comet.pos), ...vec(comet.vel), idOf(comet.holder), comet.dead ? 1 : 0],
    b: beacons.map((b) => [...vec(b.pos), BEACON_STATES.indexOf(b.state), idOf(b.claimedBy)]),
    m: missiles.map((m) => [m.id, ...vec(m.pos), ...vec(m.vel), pitch.teams.indexOf(m.team), idOf(m.target)]),
  };
}

export const beaconState = (i) => BEACON_STATES[i] ?? 'hidden';

// ── Events ────────────────────────────────────────────────────────────────
/** Events the server forwards to the pages (sound, particles, HUD, and a few that start typing). */
export const FORWARDED_EVENTS = [
  'catch', 'throw', 'bump', 'knock', 'knockdown', 'foul', 'goal', 'goal:denied', 'match:over',
  'beacon:spawn', 'beacon:claim', 'missile:load', 'missile:fire', 'missile:hit', 'missile:blast', 'missile:dodged', 'rider:spin',
  'fumble', 'shield:block', 'shield:pop', 'warden:hold', 'warden:autopass', 'rider:fell', 'solid:bump',
  'penalty:start', 'penalty:go', 'penalty:end',
];
const RIDER_KEYS = ['rider', 'by', 'from', 'victim', 'fouler', 'a', 'b', 'scorer', 'target', 'shooter', 'keeper'];

export function packEvent(type, e) {
  const out = {};
  for (const [k, v] of Object.entries(e ?? {})) {
    if (RIDER_KEYS.includes(k)) out[k] = v ? v.id : null;
    else if (k === 'beacon') out[k] = v ? v.index : null;
    else if (k === 'missile') out[k] = v ? v.id : null;
    else if (k === 'goal') out[k] = v ? v.team : null;
    else if (v?.isVector3) out[k] = vec(v);
    else if (v === null || ['string', 'number', 'boolean'].includes(typeof v)) out[k] = v;
  }
  return [type, out];
}

/** Turns ids back into this page's objects. */
export function unpackEvent([type, e], ctx, vector) {
  const byId = (id) => ctx.riders.find((r) => r.id === id) ?? null;
  const out = {};
  for (const [k, v] of Object.entries(e)) {
    if (RIDER_KEYS.includes(k)) out[k] = v === null ? null : byId(v);
    else if (k === 'beacon') out[k] = v === null ? null : ctx.beacons[v];
    else if (k === 'missile') out[k] = v === null ? null : ctx.missiles.find((m) => m.id === v) ?? null;
    else if (k === 'goal') out[k] = v ? ctx.pitch.goalOf(v) : null;
    else if (Array.isArray(v)) out[k] = vector(v);
    else out[k] = v;
  }
  return [type, out];
}

/** The line-up slots of one team: [{ role, index }] in lineup order. */
export function teamSlots() {
  const slots = [];
  for (const [role, count] of Object.entries(CONFIG.lineup)) {
    if (!CONFIG.roles[role]) continue;
    for (let index = 0; index < count; index++) slots.push({ role, index });
  }
  return slots;
}

/**
 * Where a player who wants `role` sits in an ONLINE line-up: on the team with fewer people (the first one on a
 * tie), in that role when a place of it is free there, else in the first free place of that team; null when every
 * place is taken. The server seats people of an ONLINE line-up this way.
 * @param {{ team: string, role: string, index: number }[]} seats @param {string[]} teams @param {string} role
 */
export function pickSeat(seats, teams, role) {
  const people = (team) => seats.filter((s) => s.team === team).length;
  for (const team of [...teams].sort((a, b) => people(a) - people(b))) {
    const free = teamSlots().filter((slot) => !seats.some((s) => s.team === team && s.role === slot.role && s.index === slot.index));
    if (free.length) return { team, ...(free.find((slot) => slot.role === role) ?? free[0]) };
  }
  return null;
}

export const slotName = (role, index) => {
  const name = CONFIG.roles[role]?.name ?? role;
  return (CONFIG.lineup[role] ?? 1) > 1 ? `${name} ${index + 1}` : name;
};
