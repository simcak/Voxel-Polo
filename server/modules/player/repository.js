// @ts-check
// Players: the row, and how the shared types Player and Wallet see it.

/** @typedef {import('../../../shared/src/types.js').Player} Player */
/** @typedef {import('../../../shared/src/types.js').Wallet} Wallet */

export function createPlayerRepository(db) {
  const q = {
    byId: db.prepare('SELECT * FROM players WHERE id = ?'),
    insert: db.prepare(`INSERT INTO players (id, nickname, public_nickname, locale, level, coins, restrictions, skin_id,
      card_number, card_holder, card_expires, created_at) VALUES (@id, @nickname, @public_nickname, @locale, @level, 0,
      '[]', @skin_id, @card_number, @card_holder, @card_expires, @created_at)`),
    locale: db.prepare('UPDATE players SET locale = ? WHERE id = ?'),
    skin: db.prepare('UPDATE players SET skin_id = ? WHERE id = ?'),
    restrictions: db.prepare('UPDATE players SET restrictions = ? WHERE id = ?'),
    taxDebt: db.prepare('SELECT COALESCE(SUM(amount), 0) FROM tax_liabilities WHERE player_id = ? AND paid_at IS NULL').pluck(),
  };

  return {
    get: (id) => q.byId.get(id) ?? null,
    insert: (row) => q.insert.run(row),
    setLocale: (id, locale) => q.locale.run(locale, id),
    setSkin: (id, skinId) => q.skin.run(skinId, id),
    setRestrictions: (id, list) => q.restrictions.run(JSON.stringify(list), id),
    restrictions: (row) => /** @type {Player['restrictions']} */ (JSON.parse(row.restrictions)),
    taxDebt: (id) => q.taxDebt.get(id),

    /** @returns {Player} */
    toPlayer(row) {
      return {
        id: row.id,
        nickname: row.nickname,
        publicNickname: row.public_nickname,
        locale: row.locale,
        level: row.level,
        coins: row.coins,
        taxDebt: q.taxDebt.get(row.id),
        restrictions: JSON.parse(row.restrictions),
        skinId: row.skin_id,
        createdAt: row.created_at,
      };
    },

    /** @returns {Wallet} */
    toWallet(row) {
      return {
        coins: row.coins,
        taxDebt: q.taxDebt.get(row.id),
        restrictions: JSON.parse(row.restrictions),
        gameCard: { number: row.card_number, holder: row.card_holder, expires: row.card_expires },
      };
    },
  };
}
