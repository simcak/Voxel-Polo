import { CONFIG } from '../config.js';

// Wire format shared by the LAN server (Node) and the page. Plain JSON, numbers rounded.
// Riders travel as flat arrays (see RIDER), everything that points at a rider or a Stinger uses ids.

export const NET = {
  path: '/ws',
  snapshotRate: 30,           // snapshots per second from the server
  stateRate: 30,              // own-rider updates per second from each player
  interpDelay: 0.1,           // seconds other riders are shown in the past (smooth motion)
  maxExtrapolate: 0.2,        // seconds balls are predicted ahead of the last snapshot
};

const MODES = ['fly', 'down', 'walk', 'mount', 'bench'];
const ROLES = Object.keys(CONFIG.roles);
const TRICKS = Object.keys(CONFIG.tricks.list);
export const r2 = (v) => Math.round(v * 100) / 100;
const vec = (v) => [r2(v.x), r2(v.y), r2(v.z)];

// ── Riders ────────────────────────────────────────────────────────────────
// [id, x,y,z, vx,vy,vz, yaw, pitch, speed, mode, flags, trick, trickT, drift, stun, recover, protected,
//  broomX, broomY, broomZ, broomYaw, modeTime, charge, animThrow, animCatch, animCheer, catch,
//  shove, reach, turnRate, invuln, boost, turbo, role]
const FLAG = { boosting: 1, shield: 2, atHalfLine: 4 };

export function packRider(r) {
  const flags = (r.boosting ? FLAG.boosting : 0) | (r.shield ? FLAG.shield : 0) | (r.atHalfLine ? FLAG.atHalfLine : 0);
  const trick = r.trick ? TRICKS.indexOf(r.trick.key ?? keyOf(r.trick.def)) + 1 : 0;
  const drift = r.drift.active ? r.drift.dir * (r.drift.stage + 1) : 0;
  return [
    r.id, ...vec(r.pos), ...vec(r.vel), r2(r.yaw), r2(r.pitch), r2(r.speed), MODES.indexOf(r.mode), flags,
    trick, r2(r.trick?.t ?? 0), drift, r2(r.stun), r2(r.recover), r2(r.protectedTime),
    ...vec(r.broomPos), r2(r.broomYaw ?? 0), r2(r.modeTime), r2(r.charge01),
    r2(r.anim.throw), r2(r.anim.catch), r2(r.anim.cheer), r2(r.catchTime), r2(r.shoveTime), r2(r.reachTime),
    r2(r.turnRate), r2(r.invuln), r2(r.boost), r2(r.turbo.time), ROLES.indexOf(r.role),
  ];
}

/** Reads a packed rider into a plain object (the page and the server apply the parts they own). */
export function unpackRider(a) {
  let i = 0;
  const n = () => a[i++];
  const v3 = () => [n(), n(), n()];
  const o = { id: n(), pos: v3(), vel: v3(), yaw: n(), pitch: n(), speed: n(), mode: MODES[n()] ?? 'fly' };
  const flags = n();
  o.boosting = !!(flags & FLAG.boosting);
  o.shield = !!(flags & FLAG.shield);
  o.atHalfLine = !!(flags & FLAG.atHalfLine);
  const trick = n();
  o.trick = trick ? TRICKS[trick - 1] : null;
  o.trickT = n();
  const drift = n();
  o.drift = { active: drift !== 0, dir: Math.sign(drift), stage: Math.max(0, Math.abs(drift) - 1) };
  Object.assign(o, { stun: n(), recover: n(), protectedTime: n(), broomPos: v3(), broomYaw: n(), modeTime: n(), charge01: n() });
  o.anim = { throw: n(), catch: n(), cheer: n() };
  Object.assign(o, { catchTime: n(), shoveTime: n(), reachTime: n(), turnRate: n(), invuln: n(), boost: n(), turbo: n() });
  o.role = ROLES[n()] ?? null;
  return o;
}

function keyOf(def) {
  return TRICKS.find((k) => CONFIG.tricks.list[k] === def) ?? null;
}

// ── Balls ─────────────────────────────────────────────────────────────────
const idOf = (r) => (r ? r.id : -1);

export function packBalls(ctx) {
  const { comet, stingers, glint } = ctx;
  return {
    c: [...vec(comet.pos), ...vec(comet.vel), idOf(comet.holder), comet.dead ? 1 : 0],
    s: stingers.map((s) => [...vec(s.pos), ...vec(s.vel), s.launched ? ctx.pitch.teams.indexOf(s.launchTeam) : -1, idOf(s.heldBy), idOf(s.homingTarget), idOf(s.target)]),
    g: [...vec(glint.pos), ...vec(glint.vel), glint.active ? 1 : 0, glint.visible ? 1 : 0, idOf(glint.heldBy), r2(glint.fatigue)],
  };
}

// ── Events ────────────────────────────────────────────────────────────────
/** Events the server forwards to the pages (sound, particles, HUD, and a few that start typing). */
export const FORWARDED_EVENTS = [
  'catch', 'throw', 'stinger:catch', 'stinger:throw', 'stinger:break', 'stung', 'bump', 'knock', 'knockdown', 'foul', 'goal', 'goal:denied',
  'glint:spawn', 'glint:vanish', 'glint:appear', 'glint:grab', 'glint:escaped', 'glint:caught', 'match:over',
  'fumble', 'shield:block', 'shield:pop', 'warden:hold', 'warden:autopass', 'rider:fell', 'solid:bump',
  'penalty:start', 'penalty:go', 'penalty:end',
];
const RIDER_KEYS = ['rider', 'by', 'from', 'victim', 'fouler', 'a', 'b', 'scorer', 'target', 'shooter', 'keeper'];

export function packEvent(type, e) {
  const out = {};
  for (const [k, v] of Object.entries(e ?? {})) {
    if (RIDER_KEYS.includes(k)) out[k] = v ? v.id : null;
    else if (k === 'stinger') out[k] = v ? v.index : null;
    else if (k === 'hoop') out[k] = v ? { team: v.team, index: v.index } : null;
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
    else if (k === 'stinger') out[k] = v === null ? null : ctx.stingers[v];
    else if (k === 'hoop') out[k] = v ? ctx.pitch.defendedHoops(v.team)?.[v.index] : null;
    else if (Array.isArray(v)) out[k] = vector(v);
    else out[k] = v;
  }
  return [type, out];
}

/** The line-up slots of one team: [{ role, index }] in lineup order (a rider keeps its slot when its role changes). */
export function teamSlots() {
  const slots = [];
  for (const [role, count] of Object.entries(CONFIG.lineup)) {
    if (!CONFIG.roles[role]) continue;
    for (let index = 0; index < count; index++) slots.push({ role, index });
  }
  return slots;
}

export const slotName = (role, index) => {
  const name = CONFIG.roles[role]?.name ?? role;
  return (CONFIG.lineup[role] ?? 1) > 1 ? `${name} ${index + 1}` : name;
};
