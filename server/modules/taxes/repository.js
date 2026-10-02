// @ts-check
export function createTaxRepository(db) {
  const q = {
    insert: db.prepare(`INSERT INTO tax_liabilities (id, player_id, reason_code, gross_amount, amount, created_at, due_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)`),
    unpaid: db.prepare('SELECT * FROM tax_liabilities WHERE player_id = ? AND paid_at IS NULL ORDER BY due_at'),
    overdue: db.prepare('SELECT * FROM tax_liabilities WHERE paid_at IS NULL AND due_at < ?'),
    fee: db.prepare('UPDATE tax_liabilities SET late_fee = late_fee + ?, last_fee_at = ? WHERE id = ?'),
    pay: db.prepare('UPDATE tax_liabilities SET paid_at = ? WHERE player_id = ? AND paid_at IS NULL'),
    incomes: db.prepare(`SELECT reason_code, SUM(COALESCE(gross_amount, amount)) AS gross, SUM(COALESCE(tax_amount, 0)) AS withheld
      FROM transactions WHERE player_id = ? AND (gross_amount IS NOT NULL OR reason_code IN (SELECT value FROM json_each(?)))
      GROUP BY reason_code`),
    owedTotal: db.prepare('SELECT COALESCE(SUM(amount), 0) FROM tax_liabilities WHERE player_id = ?').pluck(),
  };
  return {
    insert: (...args) => q.insert.run(...args),
    unpaid: (playerId) => q.unpaid.all(playerId),
    overdue: (now) => q.overdue.all(now),
    addFee: (id, fee, at) => q.fee.run(fee, at, id),
    payAll: (playerId, at) => q.pay.run(at, playerId),
    /** Taxable income per reason: gross and the tax withheld at once. */
    incomes: (playerId, liableReasons) => q.incomes.all(playerId, JSON.stringify(liableReasons)),
    owedTotal: (playerId) => q.owedTotal.get(playerId),
  };
}
