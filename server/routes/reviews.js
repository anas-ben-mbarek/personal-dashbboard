const express = require('express');
const db = require('../db');
const { fail } = require('../middleware/validate');

const router = express.Router();

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function isDate(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value || '');
}

function nullableText(value) {
  if (value === undefined) return undefined;
  if (value === null) return null;
  return String(value);
}

function addDays(date, amount) {
  const next = new Date(`${date}T00:00:00.000Z`);
  next.setUTCDate(next.getUTCDate() + amount);
  return next.toISOString().slice(0, 10);
}

function getWeekBounds(date = new Date()) {
  const d = typeof date === 'string' ? new Date(`${date}T00:00:00.000Z`) : new Date(date);
  const day = d.getUTCDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setUTCDate(d.getUTCDate() + diff);
  const monday = d.toISOString().slice(0, 10);
  return { week_start: monday, week_end: addDays(monday, 6) };
}

function reviewByWeekStart(weekStart) {
  return db.prepare('SELECT * FROM weekly_reviews WHERE week_start = ?').get(weekStart);
}

function ensureCurrentReview() {
  const bounds = getWeekBounds(todayIso());
  const existing = reviewByWeekStart(bounds.week_start);
  if (existing) return existing;

  db.prepare(`
    INSERT INTO weekly_reviews (week_start, week_end)
    VALUES (?, ?)
  `).run(bounds.week_start, bounds.week_end);
  return reviewByWeekStart(bounds.week_start);
}

function normalizeMood(value, fallback = null) {
  if (value === undefined || value === null || value === '') return fallback;
  const number = Number(value);
  return Number.isInteger(number) && number >= 1 && number <= 5 ? number : null;
}

function reviewPayload(body, existing = {}) {
  const payload = {
    accomplished:
      body.accomplished !== undefined ? nullableText(body.accomplished) : existing.accomplished ?? null,
    blockers: body.blockers !== undefined ? nullableText(body.blockers) : existing.blockers ?? null,
    learned: body.learned !== undefined ? nullableText(body.learned) : existing.learned ?? null,
    energy_notes:
      body.energy_notes !== undefined ? nullableText(body.energy_notes) : existing.energy_notes ?? null,
    next_week_focus:
      body.next_week_focus !== undefined ? nullableText(body.next_week_focus) : existing.next_week_focus ?? null,
    mood_rating:
      body.mood_rating !== undefined ? normalizeMood(body.mood_rating) : existing.mood_rating ?? null
  };

  if (body.mood_rating !== undefined && payload.mood_rating === null && body.mood_rating !== null && body.mood_rating !== '') {
    return { error: 'mood_rating must be between 1 and 5' };
  }
  return payload;
}

function upsertReview(weekStart, body) {
  if (!isDate(weekStart)) return { error: 'weekStart must be YYYY-MM-DD' };
  const weekEnd = addDays(weekStart, 6);
  const existing = reviewByWeekStart(weekStart);
  const payload = reviewPayload(body, existing || {});
  if (payload.error) return payload;

  if (existing) {
    db.prepare(`
      UPDATE weekly_reviews
      SET accomplished = ?,
          blockers = ?,
          learned = ?,
          energy_notes = ?,
          next_week_focus = ?,
          mood_rating = ?,
          updated_at = datetime('now')
      WHERE week_start = ?
    `).run(
      payload.accomplished,
      payload.blockers,
      payload.learned,
      payload.energy_notes,
      payload.next_week_focus,
      payload.mood_rating,
      weekStart
    );
  } else {
    db.prepare(`
      INSERT INTO weekly_reviews
        (week_start, week_end, accomplished, blockers, learned, energy_notes, next_week_focus, mood_rating)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      weekStart,
      weekEnd,
      payload.accomplished,
      payload.blockers,
      payload.learned,
      payload.energy_notes,
      payload.next_week_focus,
      payload.mood_rating
    );
  }

  return { review: reviewByWeekStart(weekStart) };
}

function weekData(weekStart) {
  const weekEnd = addDays(weekStart, 6);
  const params = { weekStart, weekEnd };

  const tasks = db
    .prepare(`
      SELECT COUNT(*) AS planned,
             SUM(CASE WHEN completed = 1 THEN 1 ELSE 0 END) AS completed
      FROM todos
      WHERE date BETWEEN @weekStart AND @weekEnd
        AND deleted_at IS NULL
    `)
    .get(params);

  const pomodoro = db
    .prepare(`
      SELECT COUNT(*) AS sessions, COALESCE(SUM(duration), 0) AS minutes
      FROM pomodoro_sessions
      WHERE date(started_at) BETWEEN @weekStart AND @weekEnd
        AND completed = 1
        AND deleted_at IS NULL
        AND type = 'focus'
    `)
    .get(params);

  const financeTotal = db
    .prepare(`
      SELECT COALESCE(SUM(amount), 0) AS spent
      FROM transactions
      WHERE type = 'spending'
        AND deleted_at IS NULL
        AND date BETWEEN @weekStart AND @weekEnd
    `)
    .get(params);

  const byCategory = db
    .prepare(`
      SELECT c.name, COALESCE(SUM(t.amount), 0) AS amount
      FROM transactions t
      LEFT JOIN transaction_categories c ON c.id = t.category_id
      WHERE t.type = 'spending'
        AND t.deleted_at IS NULL
        AND t.date BETWEEN @weekStart AND @weekEnd
      GROUP BY c.id, c.name
      ORDER BY amount DESC
      LIMIT 5
    `)
    .all(params);

  const projectChanges = db
    .prepare(`
      SELECT l.*, p.name AS project_name
      FROM project_status_log l
      JOIN projects p ON p.id = l.project_id
      WHERE date(l.changed_at) BETWEEN @weekStart AND @weekEnd
      ORDER BY l.changed_at DESC, l.id DESC
    `)
    .all(params);

  const learning = db
    .prepare(`
      SELECT id, name, status, progress, start_date, completed_date, created_at,
             NULL AS from_progress,
             progress AS to_progress
      FROM learning_topics
      WHERE deleted_at IS NULL
        AND date(created_at) <= @weekEnd
      ORDER BY status = 'In Progress' DESC, progress DESC, created_at DESC
      LIMIT 6
    `)
    .all({ weekEnd });

  return {
    week_start: weekStart,
    week_end: weekEnd,
    tasks: {
      planned: tasks.planned || 0,
      completed: tasks.completed || 0,
      rate: tasks.planned ? Math.round(((tasks.completed || 0) / tasks.planned) * 100) : 0
    },
    pomodoro: {
      sessions: pomodoro.sessions || 0,
      minutes: pomodoro.minutes || 0,
      hours: Number(((pomodoro.minutes || 0) / 60).toFixed(1))
    },
    finance: { spent: financeTotal.spent || 0, byCategory },
    projects: { changes: projectChanges },
    learning
  };
}

router.get('/current', (req, res) => {
  const review = ensureCurrentReview();
  res.json({ success: true, data: review });
});

router.get('/week-data/:weekStart', (req, res) => {
  if (!isDate(req.params.weekStart)) return fail(res, 'weekStart must be YYYY-MM-DD');
  res.json({ success: true, data: weekData(req.params.weekStart) });
});

router.get('/', (req, res) => {
  const page = Math.max(Number(req.query.page) || 1, 1);
  const limit = Math.min(Math.max(Number(req.query.limit) || 8, 1), 50);
  const offset = (page - 1) * limit;
  const params = { limit, offset };
  const countParams = {};
  const where = [];

  if (req.query.search) {
    params.search = `%${String(req.query.search).trim()}%`;
    countParams.search = params.search;
    where.push(`(
      accomplished LIKE @search OR blockers LIKE @search OR learned LIKE @search OR
      energy_notes LIKE @search OR next_week_focus LIKE @search
    )`);
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const total = db.prepare(`SELECT COUNT(*) AS count FROM weekly_reviews ${whereSql}`).get(countParams).count;
  const rows = db
    .prepare(`
      SELECT *
      FROM weekly_reviews
      ${whereSql}
      ORDER BY week_start DESC
      LIMIT @limit OFFSET @offset
    `)
    .all(params);

  res.json({
    success: true,
    data: { rows, page, limit, total, totalPages: Math.max(Math.ceil(total / limit), 1) }
  });
});

router.get('/:weekStart', (req, res) => {
  if (!isDate(req.params.weekStart)) return fail(res, 'weekStart must be YYYY-MM-DD');
  const review = reviewByWeekStart(req.params.weekStart);
  if (!review) return fail(res, 'Review not found', 404);
  res.json({ success: true, data: review });
});

router.put('/:weekStart', (req, res) => {
  const result = upsertReview(req.params.weekStart, req.body);
  if (result.error) return fail(res, result.error);
  res.json({ success: true, data: result.review });
});

router.patch('/:weekStart', (req, res) => {
  const result = upsertReview(req.params.weekStart, req.body);
  if (result.error) return fail(res, result.error);
  res.json({ success: true, data: result.review });
});

module.exports = router;
