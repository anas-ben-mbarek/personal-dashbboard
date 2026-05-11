const express = require('express');
const db = require('../db');
const { fail } = require('../middleware/validate');
const { normalizeBoolean, nowSql } = require('../lib/formatters');

const router = express.Router();
const PRIORITIES = ['Normal', 'Urgent'];
const CATEGORIES = ['Work', 'Personal', 'Errands', 'Learning'];

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function addDays(date, amount) {
  const next = new Date(`${date}T00:00:00.000Z`);
  next.setUTCDate(next.getUTCDate() + amount);
  return next.toISOString().slice(0, 10);
}

function isDate(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value || '');
}

function nullableProjectId(value) {
  if (value === undefined || value === null || value === '') return null;
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

function normalizeEstimate(value) {
  if (value === undefined || value === null || value === '') return null;
  const number = Number(value);
  return Number.isInteger(number) && number > 0 ? number : null;
}

function setting(key) {
  return db.prepare('SELECT value FROM app_settings WHERE key = ?').get(key)?.value;
}

function setSetting(key, value) {
  db.prepare(`
    INSERT INTO app_settings (key, value)
    VALUES (?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value
  `).run(key, value);
}

function getTodo(id) {
  return db
    .prepare(`
      SELECT t.*, p.name AS project_name
      FROM todos t
      LEFT JOIN projects p ON p.id = t.project_id
      WHERE t.id = ?
    `)
    .get(id);
}

function projectIsValid(projectId) {
  if (!projectId) return true;
  return Boolean(
    db.prepare('SELECT id FROM projects WHERE id = ? AND archived_at IS NULL').get(projectId)
  );
}

function validateTodoPayload(payload) {
  if (!payload.title) return 'title is required';
  if (!PRIORITIES.includes(payload.priority)) return `priority must be one of: ${PRIORITIES.join(', ')}`;
  if (!CATEGORIES.includes(payload.category)) return `category must be one of: ${CATEGORIES.join(', ')}`;
  if (!isDate(payload.date)) return 'date must be YYYY-MM-DD';
  if (!projectIsValid(payload.project_id)) return 'project_id is invalid';
  if (payload.time_estimate !== null && !Number.isInteger(payload.time_estimate)) {
    return 'time_estimate must be a positive integer';
  }
  return null;
}

function payloadFromBody(body, existing = {}) {
  return {
    title: body.title !== undefined ? String(body.title).trim() : existing.title,
    priority: body.priority !== undefined ? body.priority : existing.priority || 'Normal',
    category: body.category !== undefined ? body.category : existing.category || 'Work',
    time_estimate:
      body.time_estimate !== undefined ? normalizeEstimate(body.time_estimate) : existing.time_estimate ?? null,
    project_id: body.project_id !== undefined ? nullableProjectId(body.project_id) : existing.project_id ?? null,
    date: body.date !== undefined ? body.date : existing.date || todayIso()
  };
}

function spawnRecurringForToday() {
  const today = todayIso();
  const lastActiveDate = setting('last_active_date') || '1970-01-01';
  if (lastActiveDate >= today) {
    return { date: today, spawned: 0 };
  }

  const templates = db
    .prepare(`
      SELECT *
      FROM recurring_todos
      WHERE is_active = 1 AND deleted_at IS NULL
      ORDER BY created_at ASC, id ASC
    `)
    .all();
  let spawned = 0;
  const insert = db.prepare(`
    INSERT INTO todos
      (title, priority, category, time_estimate, date, is_recurring, recurring_id)
    VALUES (?, ?, ?, ?, ?, 1, ?)
  `);

  db.transaction(() => {
    templates.forEach((template) => {
      const exists = db
        .prepare(`
          SELECT id
          FROM todos
          WHERE date = ?
            AND recurring_id = ?
            AND deleted_at IS NULL
        `)
        .get(today, template.id);
      if (!exists) {
        insert.run(
          template.title,
          template.priority,
          template.category,
          template.time_estimate,
          today,
          template.id
        );
        spawned += 1;
      }
    });
    setSetting('last_active_date', today);
  })();

  return { date: today, spawned };
}

function dayCompletion(date) {
  return db
    .prepare(`
      SELECT COUNT(*) AS total,
             SUM(CASE WHEN completed = 1 THEN 1 ELSE 0 END) AS completed
      FROM todos
      WHERE deleted_at IS NULL AND date = ?
    `)
    .get(date);
}

function calculateStreak() {
  const today = todayIso();
  let cursor = today;
  let completion = dayCompletion(cursor);

  if (!completion.total || completion.completed !== completion.total) {
    cursor = addDays(today, -1);
    completion = dayCompletion(cursor);
    if (!completion.total || completion.completed !== completion.total) return 0;
  }

  let streak = 0;
  while (completion.total && completion.completed === completion.total) {
    streak += 1;
    cursor = addDays(cursor, -1);
    completion = dayCompletion(cursor);
  }
  return streak;
}

router.post('/spawn-recurring', (req, res) => {
  res.json({ success: true, data: spawnRecurringForToday() });
});

router.get('/stats', (req, res) => {
  const today = todayIso();
  const thisWeek = Array.from({ length: 7 }, (_, index) => {
    const date = addDays(today, index - 6);
    const row = dayCompletion(date);
    const rate = row.total ? Math.round((row.completed / row.total) * 100) : 0;
    return { date, completed: row.completed || 0, total: row.total || 0, rate, amount: rate };
  });

  const thisMonth = db
    .prepare(`
      SELECT COUNT(*) AS total,
             SUM(CASE WHEN completed = 1 THEN 1 ELSE 0 END) AS completed
      FROM todos
      WHERE deleted_at IS NULL
        AND date >= date('now', 'start of month')
        AND date < date('now', 'start of month', '+1 month')
    `)
    .get();

  const avgCompletion = db
    .prepare(`
      SELECT AVG(rate) AS average
      FROM (
        SELECT CAST(SUM(CASE WHEN completed = 1 THEN 1 ELSE 0 END) AS REAL) / COUNT(*) * 100 AS rate
        FROM todos
        WHERE deleted_at IS NULL
        GROUP BY date
      )
    `)
    .get().average;

  const bestDay = db
    .prepare(`
      SELECT weekday, AVG(rate) AS rate
      FROM (
        SELECT strftime('%w', date) AS weekday,
               CAST(SUM(CASE WHEN completed = 1 THEN 1 ELSE 0 END) AS REAL) / COUNT(*) * 100 AS rate
        FROM todos
        WHERE deleted_at IS NULL
        GROUP BY date
      )
      GROUP BY weekday
      ORDER BY rate DESC
      LIMIT 1
    `)
    .get();

  const weekdayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  res.json({
    success: true,
    data: {
      thisWeek,
      thisMonth: {
        completed: thisMonth.completed || 0,
        total: thisMonth.total || 0,
        rate: thisMonth.total ? Math.round(((thisMonth.completed || 0) / thisMonth.total) * 100) : 0
      },
      avgCompletion: Math.round(avgCompletion || 0),
      bestDayOfWeek: bestDay ? weekdayNames[Number(bestDay.weekday)] : null,
      streak: calculateStreak()
    }
  });
});

router.get('/recurring', (req, res) => {
  const rows = db
    .prepare(`
      SELECT *
      FROM recurring_todos
      WHERE deleted_at IS NULL
      ORDER BY is_active DESC, created_at DESC, id DESC
    `)
    .all();
  res.json({ success: true, data: rows });
});

router.post('/recurring', (req, res) => {
  const title = String(req.body.title || '').trim();
  const priority = req.body.priority || 'Normal';
  const category = req.body.category || 'Work';
  const timeEstimate = normalizeEstimate(req.body.time_estimate);
  if (!title) return fail(res, 'title is required');
  if (!PRIORITIES.includes(priority)) return fail(res, `priority must be one of: ${PRIORITIES.join(', ')}`);
  if (!CATEGORIES.includes(category)) return fail(res, `category must be one of: ${CATEGORIES.join(', ')}`);

  const info = db
    .prepare(`
      INSERT INTO recurring_todos (title, priority, category, time_estimate)
      VALUES (?, ?, ?, ?)
    `)
    .run(title, priority, category, timeEstimate);
  const recurring = db.prepare('SELECT * FROM recurring_todos WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json({ success: true, data: recurring });
});

router.put('/recurring/:id', (req, res) => {
  const existing = db.prepare('SELECT * FROM recurring_todos WHERE id = ? AND deleted_at IS NULL').get(req.params.id);
  if (!existing) return fail(res, 'Recurring todo not found', 404);

  const title = req.body.title !== undefined ? String(req.body.title).trim() : existing.title;
  const priority = req.body.priority !== undefined ? req.body.priority : existing.priority;
  const category = req.body.category !== undefined ? req.body.category : existing.category;
  const timeEstimate =
    req.body.time_estimate !== undefined ? normalizeEstimate(req.body.time_estimate) : existing.time_estimate;
  const isActive = req.body.is_active !== undefined ? normalizeBoolean(req.body.is_active) : existing.is_active;

  if (!title) return fail(res, 'title is required');
  if (!PRIORITIES.includes(priority)) return fail(res, `priority must be one of: ${PRIORITIES.join(', ')}`);
  if (!CATEGORIES.includes(category)) return fail(res, `category must be one of: ${CATEGORIES.join(', ')}`);

  db.prepare(`
    UPDATE recurring_todos
    SET title = ?, priority = ?, category = ?, time_estimate = ?, is_active = ?
    WHERE id = ?
  `).run(title, priority, category, timeEstimate, isActive, req.params.id);

  const recurring = db.prepare('SELECT * FROM recurring_todos WHERE id = ?').get(req.params.id);
  res.json({ success: true, data: recurring });
});

router.delete('/recurring/:id', (req, res) => {
  const existing = db.prepare('SELECT * FROM recurring_todos WHERE id = ? AND deleted_at IS NULL').get(req.params.id);
  if (!existing) return fail(res, 'Recurring todo not found', 404);

  const deletedAt = nowSql();
  db.prepare('UPDATE recurring_todos SET is_active = 0, deleted_at = ? WHERE id = ?').run(
    deletedAt,
    req.params.id
  );
  res.json({ success: true, data: { id: Number(req.params.id), is_active: 0, deleted_at: deletedAt } });
});

router.get('/', (req, res) => {
  const date = req.query.date || todayIso();
  if (!isDate(date)) return fail(res, 'date must be YYYY-MM-DD');

  const rows = db
    .prepare(`
      SELECT t.*, p.name AS project_name
      FROM todos t
      LEFT JOIN projects p ON p.id = t.project_id
      WHERE t.deleted_at IS NULL AND t.date = ?
      ORDER BY t.priority = 'Urgent' DESC, t.completed ASC, t.created_at ASC, t.id ASC
    `)
    .all(date);
  res.json({ success: true, data: rows });
});

router.post('/', (req, res) => {
  const payload = payloadFromBody(req.body);
  const error = validateTodoPayload(payload);
  if (error) return fail(res, error);

  const created = db.transaction(() => {
    let recurringId = null;
    if (normalizeBoolean(req.body.repeat_daily || req.body.is_recurring)) {
      const recurring = db
        .prepare(`
          INSERT INTO recurring_todos (title, priority, category, time_estimate)
          VALUES (?, ?, ?, ?)
        `)
        .run(payload.title, payload.priority, payload.category, payload.time_estimate);
      recurringId = recurring.lastInsertRowid;
    }

    const info = db
      .prepare(`
        INSERT INTO todos
          (title, priority, category, time_estimate, project_id, date, is_recurring, recurring_id)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        payload.title,
        payload.priority,
        payload.category,
        payload.time_estimate,
        payload.project_id,
        payload.date,
        recurringId ? 1 : 0,
        recurringId
      );

    return {
      todo: getTodo(info.lastInsertRowid),
      recurring: recurringId ? db.prepare('SELECT * FROM recurring_todos WHERE id = ?').get(recurringId) : null
    };
  })();

  res.status(201).json({ success: true, data: created });
});

router.put('/:id', (req, res) => {
  const existing = db.prepare('SELECT * FROM todos WHERE id = ? AND deleted_at IS NULL').get(req.params.id);
  if (!existing) return fail(res, 'Todo not found', 404);

  if (req.body.action === 'carry') {
    if (existing.completed) return fail(res, 'Completed todos cannot be carried over');
    const tomorrow = addDays(todayIso(), 1);
    const info = db
      .prepare(`
        INSERT INTO todos
          (title, priority, category, time_estimate, project_id, date, carried_over)
        VALUES (?, ?, ?, ?, ?, ?, 1)
      `)
      .run(
        existing.title,
        existing.priority,
        existing.category,
        existing.time_estimate,
        existing.project_id,
        tomorrow
      );
    return res.json({
      success: true,
      data: { todo: getTodo(existing.id), carriedTodo: getTodo(info.lastInsertRowid) }
    });
  }

  const payload = payloadFromBody(req.body, existing);
  const error = validateTodoPayload(payload);
  if (error) return fail(res, error);

  const completed =
    req.body.completed === undefined ? existing.completed : normalizeBoolean(req.body.completed);
  const completedAt = completed ? existing.completed_at || nowSql() : null;

  db.prepare(`
    UPDATE todos
    SET title = ?,
        priority = ?,
        category = ?,
        time_estimate = ?,
        project_id = ?,
        date = ?,
        completed = ?,
        completed_at = ?
    WHERE id = ?
  `).run(
    payload.title,
    payload.priority,
    payload.category,
    payload.time_estimate,
    payload.project_id,
    payload.date,
    completed,
    completedAt,
    req.params.id
  );

  res.json({ success: true, data: getTodo(req.params.id) });
});

router.delete('/:id', (req, res) => {
  const existing = db.prepare('SELECT * FROM todos WHERE id = ? AND deleted_at IS NULL').get(req.params.id);
  if (!existing) return fail(res, 'Todo not found', 404);

  const deletedAt = nowSql();
  db.prepare('UPDATE todos SET deleted_at = ? WHERE id = ?').run(deletedAt, req.params.id);
  res.json({ success: true, data: { id: Number(req.params.id), deleted_at: deletedAt } });
});

module.exports = router;
