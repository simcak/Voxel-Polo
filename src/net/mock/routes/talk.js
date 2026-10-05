// NPC dialogues (a state machine over shared/fixtures/scenarios.json, the stand-in for the SLM: free text is sorted
// into the scenario's categories by keywords) and the inbox of scams, ads and genuine messages.
import { CONFIG } from '../../../config.js';
import { DIALOGUE, DIALOGUE_INBOX_ACTIONS, INBOX_KIND_ACTIONS, INBOX_MAX_OPEN } from '../../../../shared/src/constants.js';
import { EVENTS } from '../../../../shared/src/events.js';
import { detectRealData } from '../../../../shared/src/realData.js';
import { nextPick, rollValues, valueTexts, withAmounts } from '../../../../shared/src/inboxPick.js';
import { fmt } from '../../../core/format.js';
import { MockError } from '../server.js';
import { FIXTURES as F } from '../fixtures.js';

const I = CONFIG.mock.inbox;
const SECOND_MS = 1000;
const scenarioOf = (id) => F.scenarios[id];
const typeOf = (id) => F.inbox.find((t) => t.id === id);
const npcOf = (id) => F.npcs.find((n) => n.id === id);
/** What a message offers: the actions of its kind (scam or not), or the endings of the dialogue it opened. */
const actionsFor = (m) => (m.dialogueId ? DIALOGUE_INBOX_ACTIONS : INBOX_KIND_ACTIONS[m.kind]);

/** Lower case without diacritics: how keywords of a scenario are matched. */
export const normalize = (text) => String(text).normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

/** The category of free text, or null: the first category with a keyword (any language) inside the text. */
export function classify(freeText, text) {
  const t = normalize(text);
  return freeText.categories.find((c) => Object.values(c.keywords).flat().some((k) => t.includes(normalize(k)))) ?? null;
}

function sessionOut(server, s) {
  const node = scenarioOf(s.scenarioId).nodes[s.node];
  const active = s.status === 'ACTIVE';
  const out = {
    id: s.id,
    npcId: s.npcId,
    npcName: server.loc(npcOf(s.npcId)?.name),
    scenarioId: s.scenarioId,
    messages: s.messages.map((m) => ({ id: m.id, from: m.from, text: server.loc(m.text), createdAt: m.createdAt })),
    allowsFreeText: active && !!node.freeText,
    status: s.status,
  };
  if (active && node.choices) out.pendingChoices = node.choices.map((c) => ({ id: c.id, label: server.loc(c.label) }));
  if (s.outcome) out.outcome = s.outcome;
  return out;
}

function say(server, s, from, text) {
  s.messages.push({ id: server.id('msg'), from, text, createdAt: server.iso() });
}

/** Moves a session to a node: its lines, and at the end the outcome (coins booked), quests and follow-up messages. */
function enter(server, s, nodeId) {
  const scenario = scenarioOf(s.scenarioId);
  const node = scenario.nodes[nodeId];
  s.node = nodeId;
  if (node.npc) say(server, s, 'NPC', node.npc);
  if (node.system) say(server, s, 'SYSTEM', node.system);
  if (!node.outcome) return;
  s.status = 'FINISHED';
  s.outcome = server.settle(scenario.outcomes[node.outcome]);
  for (const q of F.quests) if (q.npcId === s.npcId || (s.scenarioId === 'bank-scam' && q.id === CONFIG.mock.scam.questId)) server.state.quests[q.id] = 'DONE';
  if (node.followUp) sendMessage(server, scenario.followUps[node.followUp], { followUp: `${s.scenarioId}:${node.followUp}` });
  for (const fn of server.scenarioHooks) fn(s);
}

export function startSession(server, scenarioId, npcId) {
  const scenario = scenarioOf(scenarioId);
  if (!scenario) throw new MockError('NOT_FOUND', scenarioId);
  const s = { id: server.id('dlg'), npcId: npcId ?? scenario.npcId, scenarioId, node: null, messages: [], status: 'ACTIVE', outcome: null };
  server.state.dialogues[s.id] = s;
  enter(server, s, scenario.start);
  return s;
}

/** A message into the inbox; `extra` carries what the server keeps (the fixture of a follow-up, a dialogue id). */
export function sendMessage(server, template, extra = {}) {
  const m = {
    id: server.id('inbox'), kind: template.kind, sender: template.sender, subject: template.subject, body: template.body,
    mediaUrl: template.mediaUrl ?? null, resolved: false, createdAt: server.iso(), ...extra,
  };
  server.state.inbox.unshift(m);
  server.emit(EVENTS.INBOX_NEW, { message: messageOut(server, m) });
  return m;
}

export function messageOut(server, m) {
  const values = valueTexts(templateOf(m)?.vars, m.values, server.locale);
  const text = (x) => fmt(server.loc(x), values);
  const out = {
    id: m.id, kind: m.kind, sender: text(m.sender), subject: text(m.subject), body: text(m.body),
    availableActions: m.resolved ? [] : [...actionsFor(m)], resolved: m.resolved, createdAt: m.createdAt,
  };
  if (m.mediaUrl) out.mediaUrl = m.mediaUrl;
  if (m.dialogueId) out.dialogueId = m.dialogueId;
  return out;
}

/** The template of a message: the type of its fixture, or the follow-up it came from. */
function templateOf(m) {
  if (m.fixtureId) return typeOf(m.fixtureId) ?? null;
  if (m.followUp) {
    const [scenarioId, key] = m.followUp.split(':');
    return scenarioOf(scenarioId).followUps[key];
  }
  return null;
}

/** The outcome of an action: the template's own, or the lesson for any scam / genuine message (as the server). */
function outcomeOf(m, action) {
  const t = templateOf(m);
  const def = t?.actions?.[action] ?? (t ? F.lessons.inboxFallback[action]?.[t.isScam ? 'scam' : 'genuine'] : null);
  return def && withAmounts(def, m.values ?? {});
}

/** A variant of a type of the fixtures into the phone, with its numbers. */
function sendVariant(server, type, variant, values) {
  return sendMessage(server, { ...type, ...variant }, { fixtureId: type.id, variantId: variant.id, values });
}

/** The fake bank adviser writes: a dialogue of the bank scam, announced by a chat message in the inbox. */
export function startScam(server) {
  const scenario = scenarioOf(CONFIG.mock.scam.scenarioId);
  const s = startSession(server, scenario.id);
  sendMessage(server, scenario.opening, { dialogueId: s.id });
  server.state.scamSent = true;
  return s;
}

/** The next message of the inbox (as the server): the adviser's chat when its turn came, else the player's own mix. */
export function deliverNext(server) {
  const st = server.state;
  if (!st.scamSent && st.inbox.length + 1 >= I.scamAt) return void startScam(server);
  const history = st.inbox.filter((m) => m.fixtureId).reverse().map((m) => ({ typeId: m.fixtureId, variantId: m.variantId }));
  const pick = nextPick(F.inbox, history, server.random, I.scamShare);
  if (!pick) return;
  const type = typeOf(pick.typeId);
  sendVariant(server, type, type.variants.find((v) => v.id === pick.variantId), rollValues(type.vars, server.random));
}

/** The first variant of every type (each number at its minimum) and the adviser's chat at once: the DevPanel, tests. */
export function fillInbox(server) {
  const st = server.state;
  for (const type of F.inbox) {
    const [first] = type.variants;
    if (!st.inbox.some((m) => m.fixtureId === type.id && m.variantId === first.id)) sendVariant(server, type, first, rollValues(type.vars, () => 0));
  }
  if (!st.scamSent) startScam(server);
}

export function install(server) {
  const dialogue = (id) => {
    const s = server.state.dialogues[id];
    if (!s) throw new MockError('NOT_FOUND', id);
    return s;
  };
  const active = (s) => {
    if (s.status !== 'ACTIVE') throw new MockError('CONFLICT', 'finished');
    return scenarioOf(s.scenarioId).nodes[s.node];
  };

  server.route('startDialogue', ({ body }) => {
    const scenarioId = body.scenarioId ?? npcOf(body.npcId)?.scenarioId;
    if (!scenarioId) throw new MockError('NOT_FOUND', body.npcId ?? '');
    // An open conversation goes on; a finished one starts again (the player can try another path).
    const open = Object.values(server.state.dialogues).find((s) => s.scenarioId === scenarioId && s.status === 'ACTIVE');
    return sessionOut(server, open ?? startSession(server, scenarioId, body.npcId));
  });

  server.route('dialogue', ({ params }) => sessionOut(server, dialogue(params.id)));

  server.route('dialogueChoice', ({ params, body }) => {
    const s = dialogue(params.id);
    const choice = active(s).choices?.find((c) => c.id === body.choiceId);
    if (!choice) throw new MockError('VALIDATION', body.choiceId);
    say(server, s, 'PLAYER', choice.label);
    enter(server, s, choice.next);
    return sessionOut(server, s);
  });

  server.route('dialogueMessage', ({ params, body }) => {
    const s = dialogue(params.id);
    const node = active(s);
    const text = String(body.text ?? '').trim();
    if (!node.freeText || !text || text.length > DIALOGUE.maxMessageLength) throw new MockError('VALIDATION', 'text');
    if (detectRealData(text).blocked) throw new MockError('REAL_DATA_BLOCKED', 'text');
    say(server, s, 'PLAYER', text);
    enter(server, s, classify(node.freeText, text)?.next ?? node.freeText.fallback);
    return sessionOut(server, s);
  });

  server.route('inbox', () => server.state.inbox.map((m) => messageOut(server, m)));

  server.route('inboxAction', ({ params, body }) => {
    const m = server.state.inbox.find((x) => x.id === params.id);
    if (!m) throw new MockError('NOT_FOUND', params.id);
    if (m.resolved) throw new MockError('CONFLICT', 'resolved');
    if (!actionsFor(m).includes(body.action)) throw new MockError('VALIDATION', body.action);
    if (body.payload && detectRealData(body.payload).blocked) throw new MockError('REAL_DATA_BLOCKED', 'payload');
    let outcome;
    if (m.dialogueId) {
      // The chat of a scam: reporting or ignoring it ends its dialogue.
      const s = dialogue(m.dialogueId);
      if (s.status === 'ACTIVE') enter(server, s, CONFIG.mock.scam.endings[body.action]);
      outcome = s.outcome;
    } else {
      const template = outcomeOf(m, body.action);
      if (!template) throw new MockError('VALIDATION', body.action);
      outcome = server.settle(template, valueTexts(templateOf(m).vars, m.values, server.locale));
    }
    m.resolved = true;
    return outcome;
  });

  // Once the player is in a world, a message comes after each pause; none while the inbox is full.
  server.onTick((now) => {
    const st = server.state;
    if (!st.joinedAt) return;
    if (st.inbox.filter((m) => !m.resolved).length >= INBOX_MAX_OPEN) {
      st.drip.dueAt = null;
      return;
    }
    if (st.drip.dueAt === null) st.drip.dueAt = now + server.between(st.inbox.length ? I.every : I.firstAfter) * SECOND_MS;
    else if (now >= st.drip.dueAt) {
      st.drip.dueAt = null;
      deliverNext(server);
    }
  });
}
