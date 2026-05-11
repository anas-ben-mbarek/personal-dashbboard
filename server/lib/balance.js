function calculateBalance(accountId, db) {
  const account = db
    .prepare('SELECT initial_balance FROM bank_accounts WHERE id = ?')
    .get(accountId);

  if (!account) return 0;

  const result = db
    .prepare(`
      SELECT
        COALESCE(SUM(CASE WHEN type = 'earning' THEN amount ELSE 0 END), 0) AS total_earned,
        COALESCE(SUM(CASE WHEN type = 'spending' THEN amount ELSE 0 END), 0) AS total_spent,
        COALESCE(SUM(CASE WHEN type = 'transfer' AND account_id = ? THEN amount ELSE 0 END), 0) AS transfers_out,
        COALESCE(SUM(CASE WHEN type = 'transfer' AND to_account_id = ? THEN amount ELSE 0 END), 0) AS transfers_in
      FROM transactions
      WHERE (account_id = ? OR to_account_id = ?)
        AND deleted_at IS NULL
    `)
    .get(accountId, accountId, accountId, accountId);

  return (
    account.initial_balance +
    result.total_earned -
    result.total_spent -
    result.transfers_out +
    result.transfers_in
  );
}

function calculateBalanceAt(accountId, db, beforeDateExclusive) {
  const account = db
    .prepare('SELECT initial_balance FROM bank_accounts WHERE id = ?')
    .get(accountId);

  if (!account) return 0;

  const result = db
    .prepare(`
      SELECT
        COALESCE(SUM(CASE WHEN type = 'earning' THEN amount ELSE 0 END), 0) AS total_earned,
        COALESCE(SUM(CASE WHEN type = 'spending' THEN amount ELSE 0 END), 0) AS total_spent,
        COALESCE(SUM(CASE WHEN type = 'transfer' AND account_id = ? THEN amount ELSE 0 END), 0) AS transfers_out,
        COALESCE(SUM(CASE WHEN type = 'transfer' AND to_account_id = ? THEN amount ELSE 0 END), 0) AS transfers_in
      FROM transactions
      WHERE (account_id = ? OR to_account_id = ?)
        AND deleted_at IS NULL
        AND date < ?
    `)
    .get(accountId, accountId, accountId, accountId, beforeDateExclusive);

  return (
    account.initial_balance +
    result.total_earned -
    result.total_spent -
    result.transfers_out +
    result.transfers_in
  );
}

module.exports = { calculateBalance, calculateBalanceAt };
