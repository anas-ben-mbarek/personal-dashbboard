const express = require('express');
const db = require('../db');
const { calculateBalance, calculateBalanceAt } = require('../lib/balance');
const { fail, oneOf, requiredFields } = require('../middleware/validate');
const { monthBounds, nowSql } = require('../lib/formatters');

const router = express.Router();
const ACCOUNT_TYPES = ['Checking', 'Savings', 'Cash', 'Crypto', 'Other'];

function withBalance(account) {
  return account ? { ...account, balance: calculateBalance(account.id, db) } : null;
}

router.get('/monthly-balances', (req, res) => {
  const { start, endExclusive } = monthBounds(req.query.month);
  const accounts = db
    .prepare('SELECT * FROM bank_accounts WHERE archived_at IS NULL ORDER BY created_at DESC')
    .all();

  const data = accounts.map((account) => ({
    ...account,
    start_balance: calculateBalanceAt(account.id, db, start),
    end_balance: calculateBalanceAt(account.id, db, endExclusive)
  }));

  res.json({ success: true, data });
});

router.get('/', (req, res) => {
  const rows = db
    .prepare('SELECT * FROM bank_accounts WHERE archived_at IS NULL ORDER BY created_at DESC, id DESC')
    .all();
  res.json({ success: true, data: rows.map(withBalance) });
});

router.post(
  '/',
  requiredFields(['name', 'type']),
  oneOf('type', ACCOUNT_TYPES),
  (req, res) => {
    const initialBalance = Number(req.body.initial_balance ?? 0);
    if (!Number.isFinite(initialBalance)) {
      return fail(res, 'initial_balance must be a number');
    }

    const info = db
      .prepare('INSERT INTO bank_accounts (name, type, initial_balance, color) VALUES (?, ?, ?, ?)')
      .run(req.body.name.trim(), req.body.type, initialBalance, req.body.color || null);
    const account = db.prepare('SELECT * FROM bank_accounts WHERE id = ?').get(info.lastInsertRowid);
    return res.status(201).json({ success: true, data: withBalance(account) });
  }
);

router.put(
  '/:id',
  requiredFields(['name', 'type']),
  oneOf('type', ACCOUNT_TYPES),
  (req, res) => {
    const existing = db
      .prepare('SELECT * FROM bank_accounts WHERE id = ? AND archived_at IS NULL')
      .get(req.params.id);
    if (!existing) return fail(res, 'Account not found', 404);

    db.prepare('UPDATE bank_accounts SET name = ?, type = ? WHERE id = ?').run(
      req.body.name.trim(),
      req.body.type,
      req.params.id
    );
    const account = db.prepare('SELECT * FROM bank_accounts WHERE id = ?').get(req.params.id);
    return res.json({ success: true, data: withBalance(account) });
  }
);

router.delete('/:id', (req, res) => {
  const existing = db
    .prepare('SELECT * FROM bank_accounts WHERE id = ? AND archived_at IS NULL')
    .get(req.params.id);
  if (!existing) return fail(res, 'Account not found', 404);

  const transactionCount = db
    .prepare(`
      SELECT COUNT(*) AS count
      FROM transactions
      WHERE deleted_at IS NULL
        AND (account_id = ? OR to_account_id = ?)
    `)
    .get(req.params.id, req.params.id).count;

  if (transactionCount > 0) {
    return fail(res, 'Cannot archive an account that has transactions');
  }

  db.prepare('UPDATE bank_accounts SET archived_at = ? WHERE id = ?').run(nowSql(), req.params.id);
  return res.json({ success: true, data: { id: Number(req.params.id), archived_at: nowSql() } });
});

module.exports = router;
