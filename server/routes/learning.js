const express = require('express');
const db = require('../db');
const { fail } = require('../middleware/validate');
const { nowSql } = require('../lib/formatters');
const { validateOptionalUrl } = require('../lib/safeUrl');

const router = express.Router();

const SOURCE_TYPES = ['YouTube', 'Udemy', 'Book', 'Documentation', 'Mentor', 'Other'];
const STATUSES = ['Not Started', 'In Progress', 'Completed', 'On Hold'];

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function nullableText(value) {
  if (value === undefined || value === null) return null;
  const text = String(value).trim();
  return text || null;
}

function isDate(value) {
  return !value || /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function boundedInteger(value, min, max, fallback = null) {
  if (value === undefined || value === null || value === '') return fallback;
  const number = Number(value);
  if (!Number.isInteger(number) || number < min || number > max) return null;
  return number;
}

function csvValues(value) {
  return String(value || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

function addInFilter(where, params, key, column, value) {
  const values = csvValues(value);
  if (!values.length) return;
  const placeholders = values.map((_, index) => `@${key}${index}`).join(',');
  values.forEach((item, index) => {
    params[`${key}${index}`] = item;
  });
  where.push(`${column} IN (${placeholders})`);
}

function getTopic(id) {
  return db
    .prepare('SELECT * FROM learning_topics WHERE id = ? AND deleted_at IS NULL')
    .get(id);
}

function activeTags(topicId) {
  return db
    .prepare(`
      SELECT id, tag
      FROM learning_tags
      WHERE topic_id = ?
      ORDER BY tag COLLATE NOCASE ASC, id ASC
    `)
    .all(topicId);
}

function topicSessions(topicId, limit = 20) {
  return db
    .prepare(`
      SELECT *
      FROM pomodoro_sessions
      WHERE completed = 1
        AND deleted_at IS NULL
        AND type = 'focus'
        AND topic_id = ?
      ORDER BY started_at DESC, id DESC
      LIMIT ?
    `)
    .all(topicId, limit);
}

function focusSummary(topicId) {
  const row = db
    .prepare(`
      SELECT COUNT(*) AS sessions, COALESCE(SUM(duration), 0) AS minutes
      FROM pomodoro_sessions
      WHERE completed = 1
        AND deleted_at IS NULL
        AND type = 'focus'
        AND topic_id = ?
    `)
    .get(topicId);
  return {
    sessions: row.sessions || 0,
    minutes: row.minutes || 0,
    hours: Number(((row.minutes || 0) / 60).toFixed(1))
  };
}

function hydrateTopic(topic) {
  if (!topic) return null;
  const pomodoro = focusSummary(topic.id);
  return {
    ...topic,
    tags: activeTags(topic.id),
    pomodoro,
    recent_sessions: topicSessions(topic.id, 10)
  };
}

function attachListExtras(topics) {
  if (!topics.length) return topics;
  const ids = topics.map((topic) => topic.id);
  const placeholders = ids.map(() => '?').join(',');
  const tags = db
    .prepare(`
      SELECT id, topic_id, tag
      FROM learning_tags
      WHERE topic_id IN (${placeholders})
      ORDER BY tag COLLATE NOCASE ASC, id ASC
    `)
    .all(...ids);
  const focus = db
    .prepare(`
      SELECT topic_id, COUNT(*) AS sessions, COALESCE(SUM(duration), 0) AS minutes
      FROM pomodoro_sessions
      WHERE completed = 1
        AND deleted_at IS NULL
        AND type = 'focus'
        AND topic_id IN (${placeholders})
      GROUP BY topic_id
    `)
    .all(...ids);
  const tagsByTopic = tags.reduce((map, tag) => {
    if (!map.has(tag.topic_id)) map.set(tag.topic_id, []);
    map.get(tag.topic_id).push(tag);
    return map;
  }, new Map());
  const focusByTopic = focus.reduce((map, row) => {
    map.set(row.topic_id, {
      sessions: row.sessions || 0,
      minutes: row.minutes || 0,
      hours: Number(((row.minutes || 0) / 60).toFixed(1))
    });
    return map;
  }, new Map());

  return topics.map((topic) => ({
    ...topic,
    tags: tagsByTopic.get(topic.id) || [],
    pomodoro: focusByTopic.get(topic.id) || { sessions: 0, minutes: 0, hours: 0 }
  }));
}

function payloadFromBody(body, existing = {}) {
  const status = body.status !== undefined ? body.status : existing.status || 'Not Started';
  const sourceUrlResult = body.source_url !== undefined ? validateOptionalUrl(body.source_url, 'source_url') : null;
  const completedDate =
    status === 'Completed'
      ? body.completed_date !== undefined
        ? nullableText(body.completed_date)
        : existing.completed_date || todayIso()
      : body.completed_date !== undefined
        ? nullableText(body.completed_date)
        : existing.completed_date || null;

  return {
    name: body.name !== undefined ? String(body.name).trim() : existing.name,
    source_type: body.source_type !== undefined ? nullableText(body.source_type) : existing.source_type || null,
    source_url: body.source_url !== undefined
      ? sourceUrlResult.error ? '__INVALID_URL__' : sourceUrlResult.value
      : existing.source_url || null,
    status,
    progress:
      body.progress !== undefined
        ? boundedInteger(body.progress, 0, 100)
        : status === 'Completed' && existing.status !== 'Completed'
          ? 100
          : existing.progress ?? 0,
    start_date: body.start_date !== undefined ? nullableText(body.start_date) : existing.start_date || null,
    completed_date: completedDate,
    rating: body.rating !== undefined ? boundedInteger(body.rating, 1, 5) : existing.rating ?? null,
    notes: body.notes !== undefined ? String(body.notes || '') : existing.notes || ''
  };
}

function validatePayload(payload) {
  if (!payload.name) return 'name is required';
  if (payload.source_type && !SOURCE_TYPES.includes(payload.source_type)) {
    return `source_type must be one of: ${SOURCE_TYPES.join(', ')}`;
  }
  if (!STATUSES.includes(payload.status)) return `status must be one of: ${STATUSES.join(', ')}`;
  if (!Number.isInteger(payload.progress) || payload.progress < 0 || payload.progress > 100) {
    return 'progress must be an integer between 0 and 100';
  }
  if (payload.rating !== null && (!Number.isInteger(payload.rating) || payload.rating < 1 || payload.rating > 5)) {
    return 'rating must be an integer between 1 and 5';
  }
  if (!isDate(payload.start_date)) return 'start_date must be YYYY-MM-DD';
  if (!isDate(payload.completed_date)) return 'completed_date must be YYYY-MM-DD';
  if (payload.source_url && !validateOptionalUrl(payload.source_url, 'source_url').value) {
    return 'source_url must be a valid http or https URL';
  }
  return null;
}

function insertTags(topicId, tags = []) {
  const cleaned = [...new Set(tags.map((tag) => String(tag).trim()).filter(Boolean))];
  const insert = db.prepare('INSERT INTO learning_tags (topic_id, tag) VALUES (?, ?)');
  cleaned.forEach((tag) => insert.run(topicId, tag));
}

router.get('/stats', (req, res) => {
  const inProgress = db
    .prepare(`
      SELECT l.*,
             COUNT(s.id) AS focus_sessions,
             COALESCE(SUM(s.duration), 0) AS focus_minutes
      FROM learning_topics l
      LEFT JOIN pomodoro_sessions s
        ON s.topic_id = l.id
       AND s.completed = 1
       AND s.deleted_at IS NULL
       AND s.type = 'focus'
      WHERE l.deleted_at IS NULL AND l.status = 'In Progress'
      GROUP BY l.id
      ORDER BY l.created_at DESC, l.id DESC
    `)
    .all()
    .map((topic) => ({
      ...topic,
      pomodoro: {
        sessions: topic.focus_sessions || 0,
        minutes: topic.focus_minutes || 0,
        hours: Number(((topic.focus_minutes || 0) / 60).toFixed(1))
      }
    }));

  const completedThisMonth = db
    .prepare(`
      SELECT COUNT(*) AS count
      FROM learning_topics
      WHERE deleted_at IS NULL
        AND status = 'Completed'
        AND completed_date >= date('now', 'start of month')
        AND completed_date < date('now', 'start of month', '+1 month')
    `)
    .get().count;

  const totalMinutes = db
    .prepare(`
      SELECT COALESCE(SUM(duration), 0) AS minutes
      FROM pomodoro_sessions
      WHERE completed = 1
        AND deleted_at IS NULL
        AND type = 'focus'
        AND topic_id IS NOT NULL
    `)
    .get().minutes;

  const bySourceType = db
    .prepare(`
      SELECT COALESCE(source_type, 'Other') AS name, COUNT(*) AS amount
      FROM learning_topics
      WHERE deleted_at IS NULL
      GROUP BY COALESCE(source_type, 'Other')
      ORDER BY amount DESC, name ASC
    `)
    .all();

  const byStatus = db
    .prepare(`
      SELECT status AS name, COUNT(*) AS amount
      FROM learning_topics
      WHERE deleted_at IS NULL
      GROUP BY status
      ORDER BY amount DESC, name ASC
    `)
    .all();

  res.json({
    success: true,
    data: {
      inProgress,
      completedThisMonth: completedThisMonth || 0,
      totalHours: Number(((totalMinutes || 0) / 60).toFixed(1)),
      bySourceType,
      byStatus
    }
  });
});

router.get('/', (req, res) => {
  const where = ['l.deleted_at IS NULL'];
  const params = {};
  addInFilter(where, params, 'status', 'l.status', req.query.status);
  addInFilter(where, params, 'source', 'l.source_type', req.query.source_type);

  const tags = csvValues(req.query.tag);
  if (tags.length) {
    const placeholders = tags.map((_, index) => `@tag${index}`).join(',');
    tags.forEach((tag, index) => {
      params[`tag${index}`] = tag;
    });
    where.push(`
      EXISTS (
        SELECT 1
        FROM learning_tags lt
        WHERE lt.topic_id = l.id
          AND lt.tag IN (${placeholders})
      )
    `);
  }

  if (req.query.rating) {
    const rating = Number(req.query.rating);
    if (Number.isInteger(rating) && rating >= 1 && rating <= 5) {
      params.rating = rating;
      where.push('l.rating = @rating');
    }
  }

  const sort = {
    progress: 'l.progress DESC, l.created_at DESC, l.id DESC',
    name: 'l.name COLLATE NOCASE ASC, l.id DESC',
    created: 'l.created_at DESC, l.id DESC'
  }[req.query.sort || 'created'];

  const rows = db
    .prepare(`
      SELECT l.*
      FROM learning_topics l
      WHERE ${where.join(' AND ')}
      ORDER BY ${sort}
    `)
    .all(params);

  res.json({ success: true, data: attachListExtras(rows) });
});

router.post('/', (req, res) => {
  const payload = payloadFromBody(req.body);
  const error = validatePayload(payload);
  if (error) return fail(res, error);

  const topic = db.transaction(() => {
    const info = db
      .prepare(`
        INSERT INTO learning_topics
          (name, source_type, source_url, status, progress, start_date, completed_date, rating, notes)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        payload.name,
        payload.source_type,
        payload.source_url,
        payload.status,
        payload.progress,
        payload.start_date,
        payload.completed_date,
        payload.rating,
        payload.notes
      );
    if (Array.isArray(req.body.tags)) insertTags(info.lastInsertRowid, req.body.tags);
    return hydrateTopic(getTopic(info.lastInsertRowid));
  })();

  return res.status(201).json({ success: true, data: topic });
});

router.get('/:id/sessions', (req, res) => {
  if (!getTopic(req.params.id)) return fail(res, 'Learning topic not found', 404);
  return res.json({ success: true, data: topicSessions(req.params.id, 50) });
});

router.post('/tags/:id', (req, res) => {
  if (!getTopic(req.params.id)) return fail(res, 'Learning topic not found', 404);
  const tag = String(req.body.tag || '').trim();
  if (!tag) return fail(res, 'tag is required');
  const info = db.prepare('INSERT INTO learning_tags (topic_id, tag) VALUES (?, ?)').run(req.params.id, tag);
  const row = db.prepare('SELECT * FROM learning_tags WHERE id = ?').get(info.lastInsertRowid);
  return res.status(201).json({ success: true, data: row });
});

router.delete('/tags/:tagId', (req, res) => {
  const existing = db.prepare('SELECT * FROM learning_tags WHERE id = ?').get(req.params.tagId);
  if (!existing) return fail(res, 'Learning tag not found', 404);
  db.prepare('DELETE FROM learning_tags WHERE id = ?').run(req.params.tagId);
  return res.json({ success: true, data: { id: Number(req.params.tagId) } });
});

router.get('/:id', (req, res) => {
  const topic = hydrateTopic(getTopic(req.params.id));
  if (!topic) return fail(res, 'Learning topic not found', 404);
  return res.json({ success: true, data: topic });
});

router.put('/:id', (req, res) => {
  const existing = getTopic(req.params.id);
  if (!existing) return fail(res, 'Learning topic not found', 404);

  const payload = payloadFromBody(req.body, existing);
  const error = validatePayload(payload);
  if (error) return fail(res, error);

  db.prepare(`
    UPDATE learning_topics
    SET name = ?,
        source_type = ?,
        source_url = ?,
        status = ?,
        progress = ?,
        start_date = ?,
        completed_date = ?,
        rating = ?,
        notes = ?
    WHERE id = ?
  `).run(
    payload.name,
    payload.source_type,
    payload.source_url,
    payload.status,
    payload.progress,
    payload.start_date,
    payload.completed_date,
    payload.rating,
    payload.notes,
    req.params.id
  );

  return res.json({ success: true, data: hydrateTopic(getTopic(req.params.id)) });
});

router.delete('/:id', (req, res) => {
  const existing = getTopic(req.params.id);
  if (!existing) return fail(res, 'Learning topic not found', 404);
  const deletedAt = nowSql();
  db.prepare('UPDATE learning_topics SET deleted_at = ? WHERE id = ?').run(deletedAt, req.params.id);
  return res.json({ success: true, data: { id: Number(req.params.id), deleted_at: deletedAt } });
});

module.exports = router;
