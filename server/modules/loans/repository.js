// @ts-check
export function createLoanRepository(db) {
  const q = {
    insert: db.prepare('INSERT INTO loans (id, player_id, offer_id, lender_type, principal, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'),
    installment: db.prepare('INSERT INTO loan_installments (loan_id, idx, due_at, amount) VALUES (?, ?, ?, ?)'),
    get: db.prepare('SELECT * FROM loans WHERE id = ? AND player_id = ?'),
    list: db.prepare('SELECT * FROM loans WHERE player_id = ? ORDER BY created_at DESC'),
    active: db.prepare("SELECT COUNT(*) FROM loans WHERE player_id = ? AND status != 'PAID'").pluck(),
    schedule: db.prepare('SELECT * FROM loan_installments WHERE loan_id = ? ORDER BY idx'),
    due: db.prepare(`SELECT i.*, l.player_id, l.lender_type FROM loan_installments i JOIN loans l ON l.id = i.loan_id
      WHERE i.paid_at IS NULL AND i.due_at <= ? ORDER BY i.due_at`),
    pay: db.prepare('UPDATE loan_installments SET paid = paid + ?, paid_at = CASE WHEN amount - paid - ? <= 0 THEN ? END WHERE loan_id = ? AND idx = ?'),
    late: db.prepare('UPDATE loan_installments SET amount = amount + ?, late_at = ? WHERE loan_id = ? AND idx = ?'),
    status: db.prepare('UPDATE loans SET status = ? WHERE id = ?'),
  };
  return {
    insert: (...a) => q.insert.run(...a),
    addInstallment: (...a) => q.installment.run(...a),
    get: (id, playerId) => q.get.get(id, playerId) ?? null,
    list: (playerId) => q.list.all(playerId),
    activeCount: (playerId) => q.active.get(playerId),
    schedule: (loanId) => q.schedule.all(loanId),
    due: (now) => q.due.all(now),
    pay: (loanId, idx, amount, at) => q.pay.run(amount, amount, at, loanId, idx),
    late: (loanId, idx, fee, at) => q.late.run(fee, at, loanId, idx),
    setStatus: (id, status) => q.status.run(status, id),
  };
}
