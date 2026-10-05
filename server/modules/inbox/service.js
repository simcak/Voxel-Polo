// @ts-check
// The phone's inbox: e-mails, SMS, ads, videos and chats, scams and genuine ones mixed. Whether a message is a scam
// stays on the server (the template); the player decides with an action and gets a DecisionOutcome.
// Templates: content inbox, the follow-ups of scenarios (`<scenarioId>:<key>`) and the chat messages that open a
// scenario by phone (`<scenarioId>:opening`): their dialogue starts when they arrive, the message carries its
// dialogueId, and REPORT / IGNORE end it (config.inbox.chatEndings).
// Every message of a kind offers the same actions (INBOX_KIND_ACTIONS): one its template has no outcome for gets the
// lesson inboxFallback[action] for a scam or a genuine message.
// Messages arrive one by one (dripAll): only to players online, after a random pause, and never while a player has
// INBOX_MAX_OPEN unresolved ones, so they deal with what they have before more comes.
import { EVENTS } from '../../../shared/src/events.js';
import { DIALOGUE_INBOX_ACTIONS, INBOX_KIND_ACTIONS, INBOX_MAX_OPEN } from '../../../shared/src/constants.js';
import { SERVER_CONFIG } from '../../config.js';
import { AppError } from '../../plugins/errors.js';
import { assertNoRealData } from '../../dialogue/realDataGuard.js';
import { newId } from '../../lib/ids.js';
import { seconds } from '../../lib/clock.js';
import { between } from '../../lib/random.js';
import { localize } from '../../lib/text.js';
import { createInboxRepository } from './repository.js';

/** @typedef {import('../../../shared/src/types.js').InboxMessage} InboxMessage */

const I = SERVER_CONFIG.inbox;
const OPENING = 'opening';

export function createInboxService(ctx, rnd = Math.random) {
  const { db, content, clock, outcomes, bus } = ctx;
  const repo = createInboxRepository(db);

  /** Every template by id. */
  const templates = new Map(content.inbox.map((m) => [m.id, m]));
  for (const s of Object.values(content.scenarios)) {
    for (const [key, m] of Object.entries(s.followUps ?? {})) templates.set(`${s.id}:${key}`, m);
    if (!s.opening) continue;
    const endings = DIALOGUE_INBOX_ACTIONS.filter((action) => s.nodes[I.chatEndings[action]]);
    templates.set(`${s.id}:${OPENING}`, { ...s.opening, isScam: false, endings, actions: {}, scenarioId: s.id });
  }
  /** The order messages arrive in: config first, then the rest in content order. */
  const rest = [
    ...content.inbox.map((m) => m.id),
    ...Object.values(content.scenarios).filter((s) => s.opening).map((s) => `${s.id}:${OPENING}`),
  ].filter((id) => !I.first.includes(id));
  const drip = [...I.first, ...rest];
  for (const id of I.first) if (!templates.has(id)) throw new Error(`inbox.first: no inbox template ${id}`);
  /** playerId → when (ms) their next message is due. */
  const dueAt = new Map();

  /** What a message offers: the actions of its kind, or the endings of its dialogue. */
  const actionsOf = (t) => (t.scenarioId ? t.endings : INBOX_KIND_ACTIONS[t.kind]);
  /** The outcome of an action: the template's own, or the lesson for any scam / genuine message. */
  const outcomeOf = (t, action) => t.actions?.[action] ?? content.lessons.inboxFallback[action][t.isScam ? 'scam' : 'genuine'];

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
      availableActions: row.resolved ? [] : [...actionsOf(t)],
      resolved: !!row.resolved,
      createdAt: row.created_at,
    };
    if (t.mediaUrl) m.mediaUrl = t.mediaUrl;
    const dialogueId = t.scenarioId && ctx.services.dialogues.latestId(row.player_id, t.scenarioId);
    if (dialogueId) m.dialogueId = dialogueId;
    return m;
  }

  /**
   * Puts a message into a player's phone (inbox:new when online). A chat that opens a scenario starts its dialogue
   * first, so the message carries the dialogueId and the NPC has written its first line (the promise is that).
   */
  function deliver(playerId, templateId, createdAt = clock.iso()) {
    const t = templates.get(templateId);
    if (!t) throw new Error(`no inbox template ${templateId}`);
    const id = newId('inbox');
    repo.insert(id, playerId, templateId, createdAt);
    const announce = () => {
      const row = repo.get(id, playerId);
      if (row) ctx.notify(playerId, EVENTS.INBOX_NEW, { message: view(row, ctx.players.get(playerId).locale) });
    };
    if (!t.scenarioId) return Promise.resolve(announce());
    return ctx.services.dialogues.start(ctx.players.get(playerId), { scenarioId: t.scenarioId }).then(announce, (err) => {
      ctx.log.error({ err, templateId }, 'the dialogue of a phone message did not start');
      announce();
    });
  }

  /** The next message of a player: the first one of the drip they have not had (nor talked its scenario through). */
  const nextTemplate = (playerId) => drip.find((templateId) => {
    const { scenarioId } = templates.get(templateId);
    return !repo.has(playerId, templateId) && !(scenarioId && ctx.services.dialogues.latestId(playerId, scenarioId));
  });

  bus.on('scenario:finished', ({ playerId, scenario, followUp }) => {
    repo.resolveTemplate(playerId, `${scenario.id}:${OPENING}`);
    if (followUp) deliver(playerId, `${scenario.id}:${followUp}`);
  });

  return {
    templates,
    deliver,

    list: (player) => repo.list(player.id).map((row) => view(row, player.locale)),

    /**
     * An action on a message: the outcome of the template, paid once. On a chat that opened a dialogue, REPORT and
     * IGNORE end that dialogue and its outcome is the answer.
     */
    async act(player, id, { action, payload }) {
      const row = repo.get(id, player.id);
      if (!row) throw new AppError('NOT_FOUND', `inbox ${id}`);
      const t = templates.get(row.template_id);
      if (row.resolved) throw new AppError('CONFLICT', 'already resolved');
      if (!actionsOf(t).includes(action)) throw new AppError('VALIDATION', `action ${action}`);
      if (payload) assertNoRealData(payload);
      if (t.scenarioId) {
        const session = await ctx.services.dialogues.endAt(player, t.scenarioId, I.chatEndings[action]);
        repo.setAction(row.id, action); // the end of the scenario resolved the message
        return session.outcome;
      }
      return db.transaction(() => {
        if (!repo.resolve(row.id, action)) throw new AppError('CONFLICT', 'already resolved');
        return outcomes.settle(player, outcomeOf(t, action));
      })();
    },

    /**
     * Cron: the next message to each online player whose pause is over. A full inbox stops the pause; it starts again
     * once the player resolves a message.
     */
    dripAll(online = ctx.hub?.players() ?? []) {
      const now = clock.now();
      for (const playerId of online) {
        if (repo.open(playerId) >= INBOX_MAX_OPEN) {
          dueAt.delete(playerId);
          continue;
        }
        if (!dueAt.has(playerId)) {
          const [min, max] = repo.count(playerId) ? I.dripSec : I.firstAfterSec;
          dueAt.set(playerId, now + seconds(between(rnd, min, max)));
          continue;
        }
        if (now < dueAt.get(playerId)) continue;
        dueAt.delete(playerId);
        const next = nextTemplate(playerId);
        if (next) deliver(playerId, next);
      }
    },
  };
}
