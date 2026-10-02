// @ts-check
// The phone's inbox: e-mails, SMS, ads, videos and chats, scams and genuine ones mixed. Whether a message is a scam
// stays on the server (the template); the player decides with an action and gets a DecisionOutcome.
// Templates: content inbox, the follow-ups of scenarios (`<scenarioId>:<key>`) and the chat messages that open a
// scenario by phone (`<scenarioId>:opening`, they carry the scenarioId so the phone can start the dialogue).
import { EVENTS } from '../../../shared/src/events.js';
import { SERVER_CONFIG } from '../../config.js';
import { AppError } from '../../plugins/errors.js';
import { assertNoRealData } from '../../dialogue/realDataGuard.js';
import { newId } from '../../lib/ids.js';
import { hours, minutes } from '../../lib/clock.js';
import { localize } from '../../lib/text.js';
import { createInboxRepository } from './repository.js';

// CONTRACT-REQUEST: docs/contract-requests/backend-inbox-dialogue.md (scenarioId of a message that opens a dialogue)
/** @typedef {import('../../../shared/src/types.js').InboxMessage & { scenarioId?: string }} InboxMessage */

const I = SERVER_CONFIG.inbox;
const OPENING = 'opening';

export function createInboxService(ctx) {
  const { db, content, clock, outcomes, bus } = ctx;
  const repo = createInboxRepository(db);

  /** Every template by id. */
  const templates = new Map(content.inbox.map((m) => [m.id, m]));
  for (const s of Object.values(content.scenarios)) {
    for (const [key, m] of Object.entries(s.followUps ?? {})) templates.set(`${s.id}:${key}`, m);
    if (s.opening) templates.set(`${s.id}:${OPENING}`, { ...s.opening, isScam: false, availableActions: [], actions: {}, scenarioId: s.id });
  }
  /** What arrives later, one by one (content order). */
  const welcome = new Set([...I.welcome, ...I.welcomeScenarios.map((id) => `${id}:${OPENING}`)]);
  const drip = [
    ...content.inbox.map((m) => m.id),
    ...Object.values(content.scenarios).filter((s) => s.opening).map((s) => `${s.id}:${OPENING}`),
  ].filter((id) => !welcome.has(id));

  /** @returns {InboxMessage} */
  function view(row, locale) {
    const t = templates.get(row.template_id);
    /** @type {InboxMessage} */
    const m = {
      id: row.id,
      kind: t.kind,
      sender: localize(t.sender, locale),
      subject: localize(t.subject, locale),
      body: localize(t.body, locale),
      availableActions: row.resolved ? [] : t.availableActions ?? Object.keys(t.actions ?? {}),
      resolved: !!row.resolved,
      createdAt: row.created_at,
    };
    if (t.mediaUrl) m.mediaUrl = t.mediaUrl;
    if (t.scenarioId) m.scenarioId = t.scenarioId;
    return m;
  }

  /** Puts a message into a player's phone (inbox:new when online). */
  function deliver(playerId, templateId, createdAt = clock.iso()) {
    if (!templates.has(templateId)) throw new Error(`no inbox template ${templateId}`);
    const id = newId('inbox');
    repo.insert(id, playerId, templateId, createdAt);
    const { locale } = ctx.players.get(playerId);
    ctx.notify(playerId, EVENTS.INBOX_NEW, { message: view(repo.get(id, playerId), locale) });
  }

  bus.on('player:created', (playerId) => {
    for (const id of welcome) {
      const ago = templates.get(id).minutesAgo ?? 0;
      deliver(playerId, id, clock.iso(clock.now() - minutes(ago)));
    }
  });
  bus.on('scenario:finished', ({ playerId, scenario, followUp }) => {
    repo.resolveTemplate(playerId, `${scenario.id}:${OPENING}`);
    if (followUp) deliver(playerId, `${scenario.id}:${followUp}`);
  });

  return {
    templates,
    deliver,

    list: (player) => repo.list(player.id).map((row) => view(row, player.locale)),

    /** An action on a message: the outcome of the template, paid once. */
    act(player, id, { action, payload }) {
      const row = repo.get(id, player.id);
      if (!row) throw new AppError('NOT_FOUND', `inbox ${id}`);
      const t = templates.get(row.template_id);
      if (row.resolved) throw new AppError('CONFLICT', 'already resolved');
      if (!(t.availableActions ?? []).includes(action) || !t.actions?.[action]) throw new AppError('VALIDATION', `action ${action}`);
      if (payload) assertNoRealData(payload);
      return db.transaction(() => {
        if (!repo.resolve(row.id, action)) throw new AppError('CONFLICT', 'already resolved');
        return outcomes.settle(player, t.actions[action]);
      })();
    },

    /** Cron: the next message for everybody whose last one is older than dripEveryHours. */
    dripAll() {
      const due = clock.now() - hours(I.dripEveryHours);
      for (const playerId of repo.players()) {
        const latest = repo.latest(playerId);
        if (latest && Date.parse(latest) > due) continue;
        const next = drip.find((templateId) => !repo.has(playerId, templateId));
        if (next) deliver(playerId, next);
      }
    },
  };
}
