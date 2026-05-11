const express = require('express');
const db = require('../db');
const { calculateBalance } = require('../lib/balance');
const { fail, positiveNumber, requiredFields } = require('../middleware/validate');
const { monthBounds, normalizeBoolean, nowSql } = require('../lib/formatters');

const router = express.Router();

function affectedBalances(ids) {
  return [...new Set(ids.filter(Boolean).map(Number))].map((id) => ({
    account_id: id,
    balance: calculateBalance(id, db)
  }));
}

function getTransaction(id) {
  return db
    .prepare(`
      SELECT t.*, c.name AS category_name, c.type AS category_type,
             a.name AS account_name, ta.name AS to_account_name
      FROM transactions t
      LEFT JOIN transaction_categories c ON c.id = t.category_id
      JOIN bank_accounts a ON a.id = t.account_id
      LEFT JOIN bank_accounts ta ON ta.id = t.to_account_id
      WHERE t.id = ?
    `)
    .get(id);
}

function validateTransactionBody(req, res, next) {
  const type = req.body.type;
  if (!['earning', 'spending', 'transfer'].includes(type)) {
    return fail(res, 'type must be earning, spending, or transfer');
  }

  if (!req.body.date || !/^\d{4}-\d{2}-\d{2}$/.test(req.body.date)) {
    return fail(res, 'date must be YYYY-MM-DD');
  }

  const account = db
    .prepare('SELECT id FROM bank_accounts WHERE id = ? AND archived_at IS NULL')
    .get(req.body.account_id);
  if (!account) return fail(res, 'account_id is invalid');

  if (type === 'transfer') {
    const destination = db
      .prepare('SELECT id FROM bank_accounts WHERE id = ? AND archived_at IS NULL')
      .get(req.body.to_account_id);
    if (!destination) return fail(res, 'to_account_id is required for transfers');
    if (Number(req.body.to_account_id) === Number(req.body.account_id)) {
      return fail(res, 'Transfer accounts must be different');
    }
    req.body.category_id = null;
  } else {
    const category = db
      .prepare(`
        SELECT id FROM transaction_categories
        WHERE id = ? AND (type = ? OR type = 'both')
      `)
      .get(req.body.category_id, type);
    if (!category) return fail(res, 'category_id is invalid');
    req.body.to_account_id = null;
  }

  req.body.is_recurring = normalizeBoolean(req.body.is_recurring);
  return next();
}

router.get('/summary', (req, res) => {
  const { start, endExclusive } = monthBounds(req.query.month);
  const totals = db
    .prepare(`
      SELECT
        COALESCE(SUM(CASE WHEN type = 'earning' THEN amount ELSE 0 END), 0) AS earned,
        COALESCE(SUM(CASE WHEN type = 'spending' THEN amount ELSE 0 END), 0) AS spent
      FROM transactions
      WHERE deleted_at IS NULL AND date >= ? AND date < ?
    `)
    .get(start, endExclusive);

  const byCategory = db
    .prepare(`
      SELECT c.id AS category_id, c.name, COALESCE(SUM(t.amount), 0) AS amount
      FROM transactions t
      JOIN transaction_categories c ON c.id = t.category_id
      WHERE t.deleted_at IS NULL
        AND t.type = 'spending'
        AND t.date >= ? AND t.date < ?
      GROUP BY c.id, c.name
      ORDER BY amount DESC
    `)
    .all(start, endExclusive);

  res.json({
    success: true,
    data: {
      earned: totals.earned,
      spent: totals.spent,
      net: totals.earned - totals.spent,
      byCategory
    }
  });
});

router.get('/daily', (req, res) => {
  const { start, endExclusive } = monthBounds(req.query.month);
  const rows = db
    .prepare(`
      SELECT date, COALESCE(SUM(amount), 0) AS amount
      FROM transactions
      WHERE deleted_at IS NULL
        AND type = 'spending'
        AND date >= ? AND date < ?
      GROUP BY date
      ORDER BY date ASC
    `)
    .all(start, endExclusive);
  res.json({ success: true, data: rows });
});

router.get('/', (req, res) => {
  const page = Math.max(Number(req.query.page) || 1, 1);
  const limit = Math.min(Math.max(Number(req.query.limit) || 25, 1), 100);
  const offset = (page - 1) * limit;
  const sortMap = {
    date: 't.date',
    amount: 't.amount',
    category: 'c.name'
  };
  const sort = sortMap[req.query.sort] || sortMap.date;
  const order = req.query.order === 'asc' ? 'ASC' : 'DESC';
  const where = ['t.deleted_at IS NULL'];
  const params = {};

  if (req.query.account) {
    where.push('(t.account_id = @account OR t.to_account_id = @account)');
    params.account = Number(req.query.account);
  }
  if (req.query.type) {
    where.push('t.type = @type');
    params.type = req.query.type;
  }
  if (req.query.category) {
    where.push('t.category_id = @category');
    params.category = Number(req.query.category);
  }
  if (req.query.dateFrom) {
    where.push('t.date >= @dateFrom');
    params.dateFrom = req.query.dateFrom;
  }
  if (req.query.dateTo) {
    where.push('t.date <= @dateTo');
    params.dateTo = req.query.dateTo;
  }

  const whereSql = where.join(' AND ');
  const total = db
    .prepare(`SELECT COUNT(*) AS count FROM transactions t LEFT JOIN transaction_categories c ON c.id = t.category_id WHERE ${whereSql}`)
    .get(params).count;
  const rows = db
    .prepare(`
      SELECT t.*, c.name AS category_name, a.name AS account_name, ta.name AS to_account_name
      FROM transactions t
      LEFT JOIN transaction_categories c ON c.id = t.category_id
      JOIN bank_accounts a ON a.id = t.account_id
      LEFT JOIN bank_accounts ta ON ta.id = t.to_account_id
      WHERE ${whereSql}
      ORDER BY ${sort} ${order}, t.id DESC
      LIMIT @limit OFFSET @offset
    `)
    .all({ ...params, limit, offset });

  res.json({
    success: true,
    data: { rows, page, limit, total, totalPages: Math.max(Math.ceil(total / limit), 1) }
  });
});

router.post(
  '/',
  requiredFields(['amount', 'type', 'account_id', 'date']),
  positiveNumber('amount'),
  validateTransactionBody,
  (req, res) => {
    const insert = db.transaction(() => {
      let recurringId = null;
      if (req.body.is_recurring) {
        const day = Math.min(Math.max(Number(req.body.day_of_month) || new Date(req.body.date).getUTCDate(), 1), 31);
        const recurring = db
          .prepare(`
            INSERT INTO recurring_transactions (template, day_of_month, next_occurrence)
            VALUES (?, ?, ?)
          `)
          .run(JSON.stringify(req.body), day, req.body.date);
        recurringId = recurring.lastInsertRowid;
      }

      const info = db
        .prepare(`
          INSERT INTO transactions
            (amount, type, category_id, account_id, to_account_id, date, description, is_recurring, recurring_id)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          req.body.amount,
          req.body.type,
          req.body.category_id || null,
          req.body.account_id,
          req.body.to_account_id || null,
          req.body.date,
          req.body.description || null,
          req.body.is_recurring,
          recurringId
        );

      return getTransaction(info.lastInsertRowid);
    });

    const transaction = insert();
    res.status(201).json({
      success: true,
      data: {
        transaction,
        balances: affectedBalances([transaction.account_id, transaction.to_account_id])
      }
    });
  }
);

router.put(
  '/:id',
  requiredFields(['amount', 'type', 'account_id', 'date']),
  positiveNumber('amount'),
  validateTransactionBody,
  (req, res) => {
    const existing = db
      .prepare('SELECT * FROM transactions WHERE id = ? AND deleted_at IS NULL')
      .get(req.params.id);
    if (!existing) return fail(res, 'Transaction not found', 404);

    db.prepare(`
      UPDATE transactions
      SET amount = ?, type = ?, category_id = ?, account_id = ?, to_account_id = ?,
          date = ?, description = ?, is_recurring = ?
      WHERE id = ?
    `).run(
      req.body.amount,
      req.body.type,
      req.body.category_id || null,
      req.body.account_id,
      req.body.to_account_id || null,
      req.body.date,
      req.body.description || null,
      req.body.is_recurring,
      req.params.id
    );

    const transaction = getTransaction(req.params.id);
    res.json({
      success: true,
      data: {
        transaction,
        balances: affectedBalances([
          existing.account_id,
          existing.to_account_id,
          transaction.account_id,
          transaction.to_account_id
        ])
      }
    });
  }
);

router.delete('/:id', (req, res) => {
  const existing = db
    .prepare('SELECT * FROM transactions WHERE id = ? AND deleted_at IS NULL')
    .get(req.params.id);
  if (!existing) return fail(res, 'Transaction not found', 404);

  db.prepare('UPDATE transactions SET deleted_at = ? WHERE id = ?').run(nowSql(), req.params.id);
  res.json({
    success: true,
    data: {
      id: Number(req.params.id),
      balances: affectedBalances([existing.account_id, existing.to_account_id])
    }
  });
});

module.exports = router;
