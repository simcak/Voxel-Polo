// @ts-check
// Content of the game is data, not code. The base comes from shared/fixtures (the very data the game's mocks use),
// the server adds its own in server/content/*.json (mostly Kraków). Ids must be unique across both. Everything is
// checked when the server starts: references between content and every place against the Region of its city
// (not in a building, not under the terrain, on the map). A mistake stops the server with a clear message.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  BADGE_IDS, CHALLENGE_KINDS, INBOX_ACTIONS, INBOX_KIND_ACTIONS, INBOX_KINDS, ITEM_KINDS, LENDER_TYPES, LOCALES, POI_KINDS, QUEST_KINDS, QUEST_STATUSES,
  REASON_CODES, SHOP_SPECIALIZATIONS, SKIN_IDS, TAX_RATES, VERDICTS,
} from '../../shared/src/constants.js';
import { amountVar, placeholders } from '../../shared/src/inboxPick.js';
import { SERVER_CONFIG } from '../config.js';
import { districtTier, housesOf, placeProblem } from '../lib/worldGeometry.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const FIXTURES = join(HERE, '..', '..', 'shared', 'fixtures');

/** @param {string} dir @param {string} name @param {any} fallback @returns {any} */
const read = (dir, name, fallback) => {
  const path = join(dir, `${name}.json`);
  return existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : fallback;
};

/** Both lists joined; an id in both is an error. */
function joinLists(name, base, extra, key = 'id') {
  const all = [...base, ...extra];
  const seen = new Set();
  for (const item of all) {
    if (seen.has(item[key])) throw new Error(`content: duplicate ${name} id "${item[key]}"`);
    seen.add(item[key]);
  }
  return all;
}

function joinMaps(name, base, extra) {
  for (const id of Object.keys(extra)) if (id in base) throw new Error(`content: duplicate ${name} id "${id}"`);
  return { ...base, ...extra };
}

const byId = (list, key = 'id') => new Map(list.map((x) => [x[key], x]));

export function loadContent() {
  /** @param {string} name @param {any} [fallback] */
  const fx = (name, fallback = []) => read(FIXTURES, name, fallback);
  /** @param {string} name @param {any} [fallback] */
  const own = (name, fallback = []) => read(HERE, name, fallback);
  const crypto = fx('crypto', { assets: [] });

  const content = {
    texts: own('texts', {}),
    scenarios: joinMaps('scenario', fx('scenarios', {}), own('scenarios', {})),
    lessons: joinMaps('lesson', fx('lessons', {}), own('lessons', {})),
    npcs: joinLists('npc', fx('npcs'), own('npcs')),
    inbox: joinLists('inbox type', fx('inbox'), own('inbox')),
    items: joinLists('item', fx('items'), own('items'), 'itemId'),
    recipes: joinLists('recipe', fx('recipes'), own('recipes')),
    ideas: joinLists('business idea', fx('businessIdeas'), own('businessIdeas')),
    loanTemplates: joinLists('loan offer', fx('loanOffers'), own('loanOffers')),
    quests: joinLists('quest', fx('quests'), own('quests')),
    questGoals: own('questGoals', {}),
    logicPuzzles: own('logicPuzzles', {}),
    challenges: joinLists('challenge', fx('challenges'), own('challenges')),
    shops: joinLists('shop', fx('shops'), own('shops')),
    offers: joinLists('offer', fx('offers'), own('offers')),
    auctions: fx('auctions'),
    pois: joinLists('poi', fx('pois'), own('pois')),
    crypto: { ...crypto, assets: joinLists('crypto asset', crypto.assets, own('crypto', [])) },
    badges: joinLists('badge', fx('badges'), own('badges')),
  };
  const index = {
    npc: byId(content.npcs),
    inbox: byId(content.inbox),
    item: byId(content.items, 'itemId'),
    recipe: byId(content.recipes),
    idea: byId(content.ideas),
    loan: byId(content.loanTemplates),
    quest: byId(content.quests),
    challenge: byId(content.challenges),
    shop: byId(content.shops),
    offer: byId(content.offers),
    asset: byId(content.crypto.assets),
    badge: byId(content.badges),
  };
  const all = { ...content, index };
  validate(all);
  return all;
}

/** @param {ReturnType<typeof loadContent>} c */
function validate(c) {
  const errors = [];
  const fail = (what, problem) => errors.push(`${what}: ${problem}`);
  const place = (what, worldId, p) => {
    const problem = placeProblem(worldId, p);
    if (problem) fail(what, `${problem} (${p?.x}, ${p?.y}, ${p?.z})`);
  };
  const oneOf = (what, value, list) => list.includes(value) || fail(what, `"${value}" is not one of ${list.join(', ')}`);
  const outcome = (what, o) => {
    oneOf(`${what}.verdict`, o.verdict, VERDICTS);
    oneOf(`${what}.reasonCode`, o.reasonCode, REASON_CODES);
    if (!o.title || !o.explanation) fail(what, 'title and explanation are required');
  };

  // Every action a kind offers has an outcome: the message's own, or the fallback lesson for scams / genuine ones.
  const fallback = c.lessons.inboxFallback ?? {};
  for (const [a, pair] of Object.entries(fallback)) {
    oneOf('inbox fallback action', a, INBOX_ACTIONS);
    for (const side of ['scam', 'genuine']) if (pair[side]) outcome(`inbox fallback ${a} ${side}`, pair[side]);
  }

  for (const [id, s] of Object.entries(c.scenarios)) {
    const what = `scenario ${id}`;
    if (s.id !== id) fail(what, `id "${s.id}" differs from its key`);
    if (!c.index.npc.has(s.npcId)) fail(what, `unknown npc ${s.npcId}`);
    if (!s.nodes[s.start]) fail(what, `unknown start node ${s.start}`);
    for (const [key, o] of Object.entries(s.outcomes)) outcome(`${what} outcome ${key}`, o);
    for (const [nodeId, n] of Object.entries(s.nodes)) {
      const at = `${what} node ${nodeId}`;
      const next = [...(n.choices ?? []).map((ch) => ch.next), ...(n.freeText?.categories ?? []).map((k) => k.next)];
      if (n.freeText) next.push(n.freeText.fallback);
      for (const target of next) if (!s.nodes[target]) fail(at, `unknown next node ${target}`);
      if (n.outcome && !s.outcomes[n.outcome]) fail(at, `unknown outcome ${n.outcome}`);
      if (n.followUp && !s.followUps?.[n.followUp]) fail(at, `unknown follow-up ${n.followUp}`);
      if (!n.outcome && !n.choices?.length && !n.freeText) fail(at, 'a dead end (no choices, no free text, no outcome)');
    }
    for (const [key, m] of Object.entries(s.followUps ?? {})) inboxMessage(`${what} follow-up ${key}`, m);
    if (s.opening) oneOf(`${what} opening kind`, s.opening.kind, INBOX_KINDS);
  }

  function inboxMessage(what, m) {
    oneOf(`${what} kind`, m.kind, INBOX_KINDS);
    if (typeof m.isScam !== 'boolean') fail(what, 'isScam must be true or false');
    for (const a of Object.keys(m.actions ?? {})) oneOf(`${what} action`, a, INBOX_ACTIONS);
    for (const a of INBOX_KIND_ACTIONS[m.kind] ?? []) {
      if (m.actions?.[a]) outcome(`${what} action ${a}`, m.actions[a]);
      else if (!fallback[a]?.[m.isScam ? 'scam' : 'genuine']) fail(what, `no outcome for action ${a}`);
    }
  }
  // A type of message: its outcomes as above, every variant in every language, its numbers named and in range.
  for (const t of c.inbox) {
    const what = `inbox ${t.id}`;
    inboxMessage(what, t);
    const vars = t.vars ?? {};
    for (const [name, v] of Object.entries(vars)) if (!(v.min <= v.max) || (v.step ?? 1) <= 0) fail(`${what} var ${name}`, 'needs min ≤ max and a positive step');
    const known = (at, text) => {
      for (const lang of LOCALES) if (typeof text?.[lang] !== 'string') fail(at, `no ${lang} text`);
      for (const name of placeholders(Object.values(text ?? {}).join(' '))) if (!(name in vars)) fail(at, `unknown placeholder {${name}}`);
    };
    for (const [a, o] of Object.entries(t.actions ?? {})) {
      for (const key of ['title', 'explanation']) known(`${what} action ${a} ${key}`, o[key]);
      for (const x of [o.coinsDelta, o.grossAmount, ...(o.alternativePaths ?? []).map((p) => p.coinsDelta)]) {
        const name = amountVar(x);
        if (name !== null && !(name in vars)) fail(`${what} action ${a}`, `unknown amount "${x}"`);
      }
      for (const p of o.alternativePaths ?? []) known(`${what} action ${a} path`, p.outcomeSummary);
    }
    if ((t.variants?.length ?? 0) < SERVER_CONFIG.content.inboxMinVariants) fail(what, `needs at least ${SERVER_CONFIG.content.inboxMinVariants} variants`);
    const ids = new Set();
    for (const v of t.variants ?? []) {
      if (ids.has(v.id)) fail(what, `duplicate variant ${v.id}`);
      ids.add(v.id);
      for (const key of ['sender', 'subject', 'body']) known(`${what} variant ${v.id} ${key}`, v[key]);
    }
  }

  for (const b of c.badges) {
    oneOf(`badge ${b.id}`, b.id, BADGE_IDS);
    if (!b.trigger?.event) fail(`badge ${b.id}`, 'a trigger needs an event');
    if (!b.symbol || b.symbol.length > SERVER_CONFIG.content.badgeSymbolMax) fail(`badge ${b.id}`, `symbol of 1 to ${SERVER_CONFIG.content.badgeSymbolMax} characters`);
  }
  for (const id of BADGE_IDS) if (!c.index.badge.has(id)) fail(`badge ${id}`, 'missing in the content');

  for (const n of c.npcs) {
    if (n.scenarioId && !c.scenarios[n.scenarioId]) fail(`npc ${n.id}`, `unknown scenario ${n.scenarioId}`);
    if (n.position) place(`npc ${n.id}`, n.worldId, n.position);
  }
  for (const i of c.items) {
    oneOf(`item ${i.itemId} kind`, i.kind, ITEM_KINDS);
    if (i.skinId) oneOf(`item ${i.itemId} skinId`, i.skinId, SKIN_IDS);
  }
  for (const r of c.recipes) {
    for (const itemId of [r.outputItemId, ...r.inputs.map((x) => x.itemId)]) if (!c.index.item.has(itemId)) fail(`recipe ${r.id}`, `unknown item ${itemId}`);
    oneOf(`recipe ${r.id} specialization`, r.locationSpecialization, SHOP_SPECIALIZATIONS);
  }
  for (const s of c.shops) {
    oneOf(`shop ${s.id} specialization`, s.specialization, SHOP_SPECIALIZATIONS);
    place(`shop ${s.id}`, s.worldId, s.position);
    if (s.districtTier !== districtTier(s.position)) fail(`shop ${s.id}`, `districtTier ${s.districtTier}, by distance it is ${districtTier(s.position)}`);
  }
  for (const o of c.offers) {
    if (!c.index.shop.has(o.locationId)) fail(`offer ${o.id}`, `unknown shop ${o.locationId}`);
    if (!c.index.item.has(o.itemId)) fail(`offer ${o.id}`, `unknown item ${o.itemId}`);
    oneOf(`offer ${o.id} vat`, o.vat, Object.keys(TAX_RATES));
  }
  for (const i of c.ideas) oneOf(`idea ${i.id} specialization`, i.specialization, SHOP_SPECIALIZATIONS);
  for (const l of c.loanTemplates) oneOf(`loan offer ${l.id} lenderType`, l.lenderType, LENDER_TYPES);
  for (const ch of c.challenges) {
    const what = `challenge ${ch.id}`;
    oneOf(`${what} kind`, ch.kind, CHALLENGE_KINDS);
    place(what, ch.worldId, ch.position);
    for (const [i, r] of (ch.rings ?? []).entries()) place(`${what} ring ${i}`, ch.worldId, r.position);
    for (const [i, p] of (ch.rotation ?? []).entries()) place(`${what} rotation ${i}`, ch.worldId, p);
    for (const id of [ch.scenarioId, ...(c.logicPuzzles[ch.id] ?? [])].filter(Boolean)) if (!c.scenarios[id]) fail(what, `unknown scenario ${id}`);
    if (ch.kind === 'RINGS' && !(ch.rings?.length && ch.timeLimitSec)) fail(what, 'RINGS needs rings and timeLimitSec');
    if (ch.kind === 'DISCOVERY' && !ch.radius) fail(what, 'DISCOVERY needs a radius');
    if (ch.kind === 'LOGIC' && !(ch.rotation?.length && ch.activeHours && ch.scenarioId)) fail(what, 'LOGIC needs rotation, activeHours and scenarioId');
  }
  for (const q of c.quests) {
    oneOf(`quest ${q.id} kind`, q.kind, QUEST_KINDS);
    oneOf(`quest ${q.id} status`, q.status, QUEST_STATUSES);
    if (q.npcId && !c.index.npc.has(q.npcId)) fail(`quest ${q.id}`, `unknown npc ${q.npcId}`);
    if (q.position) place(`quest ${q.id}`, q.worldId, q.position);
  }
  for (const [id, puzzles] of Object.entries(c.logicPuzzles)) {
    const ch = c.index.challenge.get(id);
    if (ch?.kind !== 'LOGIC') fail(`logic puzzles ${id}`, 'not a LOGIC challenge');
    else for (const s of puzzles) if (c.scenarios[s] && c.scenarios[s].npcId !== c.scenarios[ch.scenarioId].npcId) fail(`logic puzzles ${id}`, `${s} has another npc`);
  }
  for (const [id, goal] of Object.entries(c.questGoals)) {
    if (!c.index.quest.has(id)) fail(`quest goal ${id}`, 'unknown quest');
    if (goal.scenarioId && !c.scenarios[goal.scenarioId]) fail(`quest goal ${id}`, `unknown scenario ${goal.scenarioId}`);
    if (goal.challengeId && !c.index.challenge.has(goal.challengeId)) fail(`quest goal ${id}`, `unknown challenge ${goal.challengeId}`);
  }
  for (const p of c.pois) {
    oneOf(`poi ${p.id} kind`, p.kind, POI_KINDS);
    place(`poi ${p.id}`, p.worldId, p.position);
  }
  for (const a of c.auctions) {
    const [worldId, index] = a.buildingId.split(':');
    const house = housesOf(worldId)?.[Number(index)];
    if (!house) fail(`auction ${a.id}`, `no house ${a.buildingId}`);
    else if (Math.hypot(house.x - a.position.x, house.z - a.position.z) > SERVER_CONFIG.market.houseMarkerTolerance) fail(`auction ${a.id}`, 'position is not its house');
  }
  if (errors.length) throw new Error(`The content of the game has ${errors.length} problem(s):\n  ${errors.join('\n  ')}`);
}
