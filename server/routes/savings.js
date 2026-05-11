const express = require('express');
const db = require('../db');
const { fail, positiveNumber, requiredFields } = require('../middleware/validate');
const { nowSql } = require('../lib/formatters');

const router = express.Router();
const GOAL_STATUSES = ['active', 'completed', 'archived'];

function monthsElapsed(createdAt) {
  const created = new Date(createdAt);
  const now = new Date();
  const months =
    (now.getUTCFullYear() - created.getUTCFullYear()) * 12 +
    (now.getUTCMonth() - created.getUTCMonth()) +
    1;
  return Math.max(months, 1);
}

function estimateCompletion(goal) {
  if (goal.status === 'completed') return goal.completed_at;
  if (goal.current_amount <= 0) return null;
  const averageMonthly = goal.current_amount / monthsElapsed(goal.created_at);
  const monthsRemaining = Math.ceil((goal.target_amount - goal.current_amount) / averageMonthly);
  if (monthsRemaining <= 0) return new Date().toISOString().slice(0, 10);
  const date = new Date();
  date.setUTCMonth(date.getUTCMonth() + monthsRemaining);
  return date.toISOString().slice(0, 10);
}

function recalcGoal(goalId) {
  const total = db
    .prepare('SELECT COALESCE(SUM(amount), 0) AS total FROM savings_contributions WHERE goal_id = ?')
    .get(goalId).total;
  const goal = db.prepare('SELECT * FROM savings_goals WHERE id = ?').get(goalId);
  if (!goal) return null;
  const completedAt = total >= goal.target_amount && goal.status !== 'completed' ? nowSql() : goal.completed_at;
  const status = goal.status === 'archived' ? 'archived' : total >= goal.target_amount ? 'completed' : 'active';
  db.prepare(`
    UPDATE savings_goals
    SET current_amount = ?, status = ?, completed_at = ?
    WHERE id = ?
  `).run(total, status, completedAt, goalId);
  return decorateGoal(db.prepare('SELECT * FROM savings_goals WHERE id = ?').get(goalId));
}

function decorateGoal(goal) {
  return {
    ...goal,
    progress_percent: Math.min((goal.current_amount / goal.target_amount) * 100, 100),
    estimated_completion: estimateCompletion(goal)
  };
}

router.get('/', (req, res) => {
  const rows = db.prepare('SELECT * FROM savings_goals WHERE deleted_at IS NULL ORDER BY created_at DESC, id DESC').all();
  res.json({ success: true, data: rows.map(decorateGoal) });
});

router.post('/', requiredFields(['name', 'target_amount']), positiveNumber('target_amount'), (req, res) => {
  const info = db
    .prepare('INSERT INTO savings_goals (name, target_amount, target_date) VALUES (?, ?, ?)')
    .run(req.body.name.trim(), req.body.target_amount, req.body.target_date || null);
  const goal = db.prepare('SELECT * FROM savings_goals WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json({ success: true, data: decorateGoal(goal) });
});

router.put('/:id', (req, res) => {
  const existing = db.prepare('SELECT * FROM savings_goals WHERE id = ? AND deleted_at IS NULL').get(req.params.id);
  if (!existing) return fail(res, 'Savings goal not found', 404);

  const targetAmount =
    req.body.target_amount === undefined ? existing.target_amount : Number(req.body.target_amount);
  if (!Number.isFinite(targetAmount) || targetAmount <= 0) {
    return fail(res, 'target_amount must be a positive number');
  }

  const status = req.body.status || existing.status;
  if (!GOAL_STATUSES.includes(status)) {
    return fail(res, `status must be one of: ${GOAL_STATUSES.join(', ')}`);
  }

  const name = req.body.name === undefined ? existing.name : req.body.name.trim();
  if (!name) return fail(res, 'name is required');

  db.prepare(`
    UPDATE savings_goals
    SET name = ?, target_amount = ?, target_date = ?, status = ?
    WHERE id = ?
  `).run(
    name,
    targetAmount,
    req.body.target_date || null,
    status,
    req.params.id
  );
  res.json({ success: true, data: recalcGoal(req.params.id) });
});

router.post(
  '/:id/contribute',
  requiredFields(['amount', 'date']),
  positiveNumber('amount'),
  (req, res) => {
    const existing = db.prepare('SELECT * FROM savings_goals WHERE id = ? AND deleted_at IS NULL').get(req.params.id);
    if (!existing) return fail(res, 'Savings goal not found', 404);
    if (existing.status === 'archived') return fail(res, 'Cannot contribute to an archived goal');

    const run = db.transaction(() => {
      db.prepare(`
        INSERT INTO savings_contributions (goal_id, amount, note, date)
        VALUES (?, ?, ?, ?)
      `).run(req.params.id, req.body.amount, req.body.note || null, req.body.date);
      return recalcGoal(req.params.id);
    });

    res.status(201).json({ success: true, data: run() });
  }
);

router.delete('/:id', (req, res) => {
  const existing = db.prepare('SELECT * FROM savings_goals WHERE id = ? AND deleted_at IS NULL').get(req.params.id);
  if (!existing) return fail(res, 'Savings goal not found', 404);

  const deletedAt = nowSql();
  db.prepare('UPDATE savings_goals SET deleted_at = ? WHERE id = ?').run(deletedAt, req.params.id);
  res.json({ success: true, data: { id: Number(req.params.id), deleted_at: deletedAt } });
});

module.exports = router;
