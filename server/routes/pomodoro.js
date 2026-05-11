const express = require('express');
const db = require('../db');
const { fail } = require('../middleware/validate');
const { normalizeBoolean, nowSql } = require('../lib/formatters');

const router = express.Router();
const SESSION_TYPES = ['focus', 'short_break', 'long_break'];

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function addDays(date, amount) {
  const next = new Date(`${date}T00:00:00.000Z`);
  next.setUTCDate(next.getUTCDate() + amount);
  return next.toISOString().slice(0, 10);
}

function getSettings() {
  return db.prepare('SELECT * FROM pomodoro_settings WHERE id = 1').get();
}

function positiveInteger(value, fallback) {
  const number = Number(value ?? fallback);
  return Number.isInteger(number) && number > 0 ? number : null;
}

function normalizeOptionalId(value) {
  if (value === undefined || value === null || value === '') return null;
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

function getSession(id) {
  return db
    .prepare(`
      SELECT s.*, p.name AS project_name, l.name AS topic_name
      FROM pomodoro_sessions s
      LEFT JOIN projects p ON p.id = s.project_id
      LEFT JOIN learning_topics l ON l.id = s.topic_id
      WHERE s.id = ?
    `)
    .get(id);
}

function hasFocusSession(date) {
  return (
    db
      .prepare(`
        SELECT COUNT(*) AS count
        FROM pomodoro_sessions
        WHERE completed = 1
          AND deleted_at IS NULL
          AND type = 'focus'
          AND date(started_at) = ?
      `)
      .get(date).count > 0
  );
}

function calculateStreak() {
  const today = todayIso();
  let cursor = today;

  if (!hasFocusSession(cursor)) {
    cursor = addDays(today, -1);
    if (!hasFocusSession(cursor)) return 0;
  }

  let streak = 0;
  while (hasFocusSession(cursor)) {
    streak += 1;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

router.get('/settings', (req, res) => {
  res.json({ success: true, data: getSettings() });
});

router.put('/settings', (req, res) => {
  const existing = getSettings();
  const next = {
    focus_duration: positiveInteger(req.body.focus_duration, existing.focus_duration),
    short_break: positiveInteger(req.body.short_break, existing.short_break),
    long_break: positiveInteger(req.body.long_break, existing.long_break),
    sessions_before_long_break: positiveInteger(
      req.body.sessions_before_long_break,
      existing.sessions_before_long_break
    ),
    sound_enabled:
      req.body.sound_enabled === undefined ? existing.sound_enabled : normalizeBoolean(req.body.sound_enabled)
  };

  if (
    !next.focus_duration ||
    !next.short_break ||
    !next.long_break ||
    !next.sessions_before_long_break
  ) {
    return fail(res, 'Pomodoro durations and session count must be positive integers');
  }

  db.prepare(`
    UPDATE pomodoro_settings
    SET focus_duration = ?,
        short_break = ?,
        long_break = ?,
        sessions_before_long_break = ?,
        sound_enabled = ?
    WHERE id = 1
  `).run(
    next.focus_duration,
    next.short_break,
    next.long_break,
    next.sessions_before_long_break,
    next.sound_enabled
  );

  return res.json({ success: true, data: getSettings() });
});

router.post('/sessions', (req, res) => {
  const duration = positiveInteger(req.body.duration);
  const type = req.body.type || 'focus';
  const projectId = normalizeOptionalId(req.body.project_id);
  const topicId = normalizeOptionalId(req.body.topic_id);
  const startedAt = req.body.started_at || nowSql();

  if (!duration) return fail(res, 'duration must be a positive integer');
  if (!SESSION_TYPES.includes(type)) return fail(res, 'type must be focus, short_break, or long_break');
  if (!startedAt) return fail(res, 'started_at is required');

  if (projectId) {
    const project = db
      .prepare('SELECT id FROM projects WHERE id = ? AND archived_at IS NULL')
      .get(projectId);
    if (!project) return fail(res, 'project_id is invalid');
  }

  if (topicId) {
    const topic = db.prepare('SELECT id FROM learning_topics WHERE id = ?').get(topicId);
    if (!topic) return fail(res, 'topic_id is invalid');
  }

  const info = db
    .prepare(`
      INSERT INTO pomodoro_sessions
        (label, duration, type, project_id, topic_id, started_at, completed)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      req.body.label?.trim() || null,
      duration,
      type,
      projectId,
      topicId,
      startedAt,
      req.body.completed === undefined ? 1 : normalizeBoolean(req.body.completed)
    );

  return res.status(201).json({ success: true, data: getSession(info.lastInsertRowid) });
});

router.get('/sessions', (req, res) => {
  const page = Math.max(Number(req.query.page) || 1, 1);
  const limit = Math.min(Math.max(Number(req.query.limit) || 10, 1), 100);
  const offset = (page - 1) * limit;
  const where = ['s.deleted_at IS NULL'];
  const params = {};

  if (req.query.project) {
    where.push('s.project_id = @project');
    params.project = Number(req.query.project);
  }
  if (req.query.topic) {
    where.push('s.topic_id = @topic');
    params.topic = Number(req.query.topic);
  }
  if (req.query.date) {
    where.push('date(s.started_at) = @date');
    params.date = req.query.date;
  }
  if (req.query.dateFrom) {
    where.push('date(s.started_at) >= @dateFrom');
    params.dateFrom = req.query.dateFrom;
  }
  if (req.query.dateTo) {
    where.push('date(s.started_at) <= @dateTo');
    params.dateTo = req.query.dateTo;
  }

  const whereSql = where.join(' AND ');
  const total = db
    .prepare(`SELECT COUNT(*) AS count FROM pomodoro_sessions s WHERE ${whereSql}`)
    .get(params).count;
  const rows = db
    .prepare(`
      SELECT s.*, p.name AS project_name, l.name AS topic_name
      FROM pomodoro_sessions s
      LEFT JOIN projects p ON p.id = s.project_id
      LEFT JOIN learning_topics l ON l.id = s.topic_id
      WHERE ${whereSql}
      ORDER BY s.started_at DESC, s.id DESC
      LIMIT @limit OFFSET @offset
    `)
    .all({ ...params, limit, offset });

  return res.json({
    success: true,
    data: { rows, page, limit, total, totalPages: Math.max(Math.ceil(total / limit), 1) }
  });
});

router.get('/stats', (req, res) => {
  const today = todayIso();
  const todayStats = db
    .prepare(`
      SELECT COUNT(*) AS sessions, COALESCE(SUM(duration), 0) AS minutes
      FROM pomodoro_sessions
      WHERE completed = 1
        AND deleted_at IS NULL
        AND type = 'focus'
        AND date(started_at) = ?
    `)
    .get(today);

  const allTime = db
    .prepare(`
      SELECT COUNT(*) AS sessions, COALESCE(SUM(duration), 0) AS minutes
      FROM pomodoro_sessions
      WHERE completed = 1 AND deleted_at IS NULL AND type = 'focus'
    `)
    .get();

  const thisWeek = Array.from({ length: 7 }, (_, index) => {
    const date = addDays(today, index - 6);
    const sessions = db
      .prepare(`
        SELECT COUNT(*) AS count
        FROM pomodoro_sessions
        WHERE completed = 1
          AND deleted_at IS NULL
          AND type = 'focus'
          AND date(started_at) = ?
      `)
      .get(date).count;
    return { date, amount: sessions };
  });

  const byProject = db
    .prepare(`
      SELECT p.id, p.name, COUNT(s.id) AS sessions, COALESCE(SUM(s.duration), 0) AS minutes,
             COALESCE(SUM(s.duration), 0) AS amount
      FROM pomodoro_sessions s
      JOIN projects p ON p.id = s.project_id
      WHERE s.completed = 1
        AND s.deleted_at IS NULL
        AND s.type = 'focus'
        AND p.archived_at IS NULL
      GROUP BY p.id, p.name
      ORDER BY minutes DESC
      LIMIT 10
    `)
    .all();

  const byTopic = db
    .prepare(`
      SELECT l.id, l.name, COUNT(s.id) AS sessions, COALESCE(SUM(s.duration), 0) AS minutes,
             COALESCE(SUM(s.duration), 0) AS amount
      FROM pomodoro_sessions s
      JOIN learning_topics l ON l.id = s.topic_id
      WHERE s.completed = 1
        AND s.deleted_at IS NULL
        AND s.type = 'focus'
      GROUP BY l.id, l.name
      ORDER BY minutes DESC
      LIMIT 10
    `)
    .all();

  return res.json({
    success: true,
    data: {
      today: {
        sessions: todayStats.sessions,
        minutes: todayStats.minutes
      },
      thisWeek,
      allTime: {
        sessions: allTime.sessions,
        minutes: allTime.minutes,
        hours: Number((allTime.minutes / 60).toFixed(1))
      },
      streak: calculateStreak(),
      byProject,
      byTopic
    }
  });
});

module.exports = router;
