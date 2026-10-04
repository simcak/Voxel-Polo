// @ts-check
// Achievement badges: proof of what a player learned, never money. What earns a badge is content (badges.json: an
// event of the bus and the fields it must match); earning is instant and in the game, minting it on the chain comes
// after, by the worker (mintPending), so no request ever waits for Solana and the game works without it.
import { triggers } from '../../../shared/src/badges.js';
import { EVENTS } from '../../../shared/src/events.js';
import { summarizeTransaction } from '../../../shared/src/solanaRead.js';
import { isSolanaAddress } from '../../../shared/src/realData.js';
import { SERVER_CONFIG } from '../../config.js';
import { AppError } from '../../plugins/errors.js';
import { fill, localize } from '../../lib/text.js';

/** @typedef {import('../../../shared/src/types.js').Badge} Badge */
/** @typedef {import('../../../shared/src/types.js').BadgeDef} BadgeDef */

const B = SERVER_CONFIG.badges;

export function createBadgeService(ctx) {
  const { db, clock, content, bus, texts } = ctx;
  const chain = ctx.chain;
  const q = {
    award: db.prepare('INSERT OR IGNORE INTO badges (player_id, badge_id, earned_at) VALUES (?, ?, ?)'),
    get: db.prepare('SELECT * FROM badges WHERE player_id = ? AND badge_id = ?'),
    list: db.prepare('SELECT * FROM badges WHERE player_id = ? ORDER BY earned_at, badge_id'),
    // Not on the chain yet, or minted with a copy still owed to the wallet it was claimed to.
    waiting: db.prepare(`SELECT * FROM badges WHERE attempts < ? AND (status != 'MINTED' OR (claimed_to IS NOT NULL AND claim_signature IS NULL))
      ORDER BY attempts, earned_at LIMIT ?`),
    minted: db.prepare("UPDATE badges SET status = 'MINTED', owner = ?, signature = ? WHERE player_id = ? AND badge_id = ?"),
    copied: db.prepare('UPDATE badges SET claim_signature = ? WHERE player_id = ? AND badge_id = ?'),
    failed: db.prepare("UPDATE badges SET attempts = attempts + 1, status = CASE status WHEN 'MINTED' THEN status ELSE 'FAILED' END WHERE player_id = ? AND badge_id = ?"),
    claim: db.prepare('UPDATE badges SET claimed_to = ?, claim_signature = NULL, attempts = 0 WHERE player_id = ?'),
  };

  /** @returns {Badge} */
  function out(row) {
    /** @type {Badge} */
    const badge = { badgeId: row.badge_id, earnedAt: row.earned_at, status: row.status };
    if (row.owner) badge.owner = row.owner;
    if (row.signature) badge.signature = row.signature;
    if (row.claimed_to) badge.claimedTo = row.claimed_to;
    return badge;
  }

  const updated = (playerId, badgeId) => ctx.notify(playerId, EVENTS.BADGE_UPDATED, { badge: out(q.get.get(playerId, badgeId)) });

  /** Earns a badge once; the player hears of it at once, the chain gets it later. */
  function award(playerId, badgeId) {
    if (!q.award.run(playerId, badgeId, clock.iso()).changes) return;
    updated(playerId, badgeId);
    const player = ctx.players.get(playerId);
    const def = content.index.badge.get(badgeId);
    const n = texts.notifications.badgeEarned;
    const name = localize(def.name, player.locale);
    ctx.notify(playerId, EVENTS.NOTIFICATION, { notification: { kind: 'BADGE', title: fill(localize(n.title, player.locale), { name }), body: localize(def.description, player.locale), refId: badgeId } });
  }

  for (const def of content.badges) {
    bus.on(def.trigger.event, (event) => {
      if (event.playerId && triggers(def.trigger, def.trigger.event, event)) award(event.playerId, def.id);
    });
  }

  /** @returns {BadgeDef[]} */
  const defs = (locale) => content.badges.map((d) => {
    /** @type {BadgeDef} */
    const def = { id: d.id, name: localize(d.name, locale), description: localize(d.description, locale) };
    const mint = chain.mintOf(d.id);
    if (mint) def.mint = mint;
    return def;
  });

  /** @returns {import('../../../shared/src/api.js').BadgeBook} */
  const book = (player) => {
    const b = { defs: defs(player.locale), earned: q.list.all(player.id).map(out), ...(chain.sample ? { sample: true } : {}) };
    // Relative without PUBLIC_URL: the game came from this server, so its own address is the right one.
    return chain.issuer ? { ...b, verifyUrl: `${ctx.env.PUBLIC_URL ?? ''}${B.verifyPath}` } : b;
  };
  /** Transactions never change: each is fetched from the chain once. */
  const transactions = new Map();

  /** One waiting badge to the chain: the player's own token first, then the copy for the claimed wallet. */
  async function send(row) {
    if (row.status !== 'MINTED') {
      const owner = chain.ownerOf(row.player_id);
      const signature = await chain.mint(row.badge_id, owner);
      q.minted.run(owner, signature, row.player_id, row.badge_id);
    } else {
      q.copied.run(await chain.mint(row.badge_id, row.claimed_to), row.player_id, row.badge_id);
    }
    updated(row.player_id, row.badge_id);
  }

  let running = false;
  return {
    award,
    book,

    /** GET /badges/:badgeId/transaction: the minting transaction of an own badge, as a story. */
    async transaction(player, badgeId) {
      const row = q.get.get(player.id, badgeId);
      if (!row?.signature) throw new AppError('NOT_FOUND', `badge ${badgeId}`);
      if (!chain.enabled) throw new AppError('CONFLICT', 'no chain');
      if (!transactions.has(row.signature)) {
        const tx = await chain.transaction(row.signature);
        if (!tx) throw new AppError('NOT_FOUND', `transaction ${row.signature}`);
        transactions.set(row.signature, summarizeTransaction(tx, { owner: row.owner, mint: chain.mintOf(badgeId) }));
      }
      return transactions.get(row.signature);
    },

    /** POST /badges/claim: copies of the badges for the wallet of a parent or teacher (a public address only). */
    claim(player, address) {
      if (!isSolanaAddress(address)) throw new AppError('VALIDATION', 'address');
      q.claim.run(address, player.id);
      return book(player);
    },

    /** The worker: sends what waits, a batch at a time; a failure is tried again up to maxAttempts. */
    async mintPending() {
      if (!chain.enabled || running) return 0;
      running = true;
      let sent = 0;
      try {
        for (const row of q.waiting.all(B.maxAttempts, B.batch)) {
          try {
            if (!chain.mintOf(row.badge_id)) throw new Error(`no mint for ${row.badge_id} (run chain:setup again)`);
            await send(row);
            sent += 1;
          } catch (error) {
            q.failed.run(row.player_id, row.badge_id);
            ctx.log.warn({ err: error, badge: row.badge_id }, 'badge mint failed');
          }
        }
      } finally {
        running = false;
      }
      return sent;
    },
  };
}
