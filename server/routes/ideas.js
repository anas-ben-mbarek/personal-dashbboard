const express = require('express');
const db = require('../db');
const { fail } = require('../middleware/validate');
const { nowSql } = require('../lib/formatters');
const { normalizeUrlList } = require('../lib/safeUrl');

const router = express.Router();

const STATUSES = ['Raw Idea', 'Researching', 'Validated', 'Rejected', 'Converted to Project'];
const CATEGORIES = ['App', 'Business', 'Content', 'Tool', 'Feature', 'Other'];

function nullableText(value) {
  if (value === undefined || value === null) return null;
  const text = String(value).trim();
  return text || null;
}

function nullableId(value) {
  if (value === undefined || value === null || value === '') return null;
  const number = Number(value);
  return Number.isInteger(number) && number > 0 ? number : null;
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

function normalizeLinks(value) {
  if (Array.isArray(value)) {
    return normalizeUrlList(value);
  }
  if (typeof value === 'string') {
    const text = value.trim();
    if (!text) return [];
    try {
      const parsed = JSON.parse(text);
      if (Array.isArray(parsed)) return normalizeUrlList(parsed);
    } catch (error) {
      return normalizeUrlList(text.split(/\r?\n|,/));
    }
  }
  return [];
}

function linksToText(value) {
  return JSON.stringify(normalizeLinks(value));
}

function serializeIdea(idea) {
  if (!idea) return null;
  return {
    ...idea,
    reference_links: normalizeLinks(idea.reference_links)
  };
}

function getIdea(id, { includeArchived = true } = {}) {
  const where = includeArchived ? 'id = ?' : 'id = ? AND archived_at IS NULL';
  return db.prepare(`SELECT * FROM ideas WHERE ${where}`).get(id);
}

function payloadFromBody(body, existing = {}) {
  return {
    title: body.title !== undefined ? String(body.title).trim() : existing.title,
    description: body.description !== undefined ? nullableText(body.description) : existing.description || null,
    problem_solved:
      body.problem_solved !== undefined ? nullableText(body.problem_solved) : existing.problem_solved || null,
    status: body.status !== undefined ? body.status : existing.status || 'Raw Idea',
    category: body.category !== undefined ? body.category : existing.category || 'App',
    excitement:
      body.excitement !== undefined ? Number(body.excitement) : Number(existing.excitement || 3),
    reference_links:
      body.reference_links !== undefined ? linksToText(body.reference_links) : existing.reference_links || '[]',
    notes: body.notes !== undefined ? String(body.notes || '') : existing.notes || '',
    project_id: body.project_id !== undefined ? nullableId(body.project_id) : existing.project_id ?? null
  };
}

function validatePayload(payload) {
  if (!payload.title) return 'title is required';
  if (!STATUSES.includes(payload.status)) return `status must be one of: ${STATUSES.join(', ')}`;
  if (!CATEGORIES.includes(payload.category)) return `category must be one of: ${CATEGORIES.join(', ')}`;
  if (!Number.isInteger(payload.excitement) || payload.excitement < 1 || payload.excitement > 5) {
    return 'excitement must be an integer between 1 and 5';
  }
  if (payload.project_id) {
    const project = db
      .prepare('SELECT id FROM projects WHERE id = ? AND archived_at IS NULL')
      .get(payload.project_id);
    if (!project) return 'project_id is invalid';
  }
  return null;
}

function listIdeas({ archived = false, query = {} } = {}) {
  const where = [archived ? 'i.archived_at IS NOT NULL' : 'i.archived_at IS NULL'];
  const params = {};
  addInFilter(where, params, 'status', 'i.status', query.status);
  addInFilter(where, params, 'category', 'i.category', query.category);

  const sort = {
    date: 'i.created_at DESC, i.id DESC',
    excitement: 'i.excitement DESC, i.created_at DESC, i.id DESC'
  }[query.sort || 'excitement'];

  return db
    .prepare(`
      SELECT i.*, p.name AS project_name
      FROM ideas i
      LEFT JOIN projects p ON p.id = i.project_id
      WHERE ${where.join(' AND ')}
      ORDER BY ${sort}
    `)
    .all(params)
    .map(serializeIdea);
}

router.get('/archived', (req, res) => {
  return res.json({ success: true, data: listIdeas({ archived: true, query: req.query }) });
});

router.get('/', (req, res) => {
  return res.json({ success: true, data: listIdeas({ archived: false, query: req.query }) });
});

router.post('/', (req, res) => {
  const payload = payloadFromBody(req.body);
  const error = validatePayload(payload);
  if (error) return fail(res, error);

  const info = db
    .prepare(`
      INSERT INTO ideas
        (title, description, problem_solved, status, category, excitement, reference_links, project_id, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      payload.title,
      payload.description,
      payload.problem_solved,
      payload.status,
      payload.category,
      payload.excitement,
      payload.reference_links,
      payload.project_id,
      payload.notes
    );

  return res.status(201).json({ success: true, data: serializeIdea(getIdea(info.lastInsertRowid)) });
});

router.put('/:id', (req, res) => {
  const existing = getIdea(req.params.id);
  if (!existing) return fail(res, 'Idea not found', 404);
  const payload = payloadFromBody(req.body, existing);
  const error = validatePayload(payload);
  if (error) return fail(res, error);

  db.prepare(`
    UPDATE ideas
    SET title = ?,
        description = ?,
        problem_solved = ?,
        status = ?,
        category = ?,
        excitement = ?,
        reference_links = ?,
        project_id = ?,
        notes = ?
    WHERE id = ?
  `).run(
    payload.title,
    payload.description,
    payload.problem_solved,
    payload.status,
    payload.category,
    payload.excitement,
    payload.reference_links,
    payload.project_id,
    payload.notes,
    req.params.id
  );

  return res.json({ success: true, data: serializeIdea(getIdea(req.params.id)) });
});

router.delete('/:id', (req, res) => {
  const existing = getIdea(req.params.id);
  if (!existing) return fail(res, 'Idea not found', 404);
  const archivedAt = nowSql();
  db.prepare('UPDATE ideas SET archived_at = ? WHERE id = ?').run(archivedAt, req.params.id);
  return res.json({ success: true, data: { id: Number(req.params.id), archived_at: archivedAt } });
});

router.post('/:id/convert', (req, res) => {
  const existing = getIdea(req.params.id, { includeArchived: false });
  if (!existing) return fail(res, 'Idea not found', 404);
  if (existing.status === 'Converted to Project') return fail(res, 'Idea is already converted');
  if (existing.status === 'Rejected') return fail(res, 'Rejected ideas cannot be converted');

  const result = db.transaction(() => {
    const projectInfo = db
      .prepare(`
        INSERT INTO projects (name, description, status, priority, category)
        VALUES (?, ?, 'Planning', 'Medium', 'Personal')
      `)
      .run(existing.title, existing.description);
    db.prepare('INSERT INTO project_status_log (project_id, from_status, to_status) VALUES (?, ?, ?)').run(
      projectInfo.lastInsertRowid,
      null,
      'Planning'
    );
    db.prepare(`
      UPDATE ideas
      SET status = 'Converted to Project',
          project_id = ?
      WHERE id = ?
    `).run(projectInfo.lastInsertRowid, existing.id);

    const project = db.prepare('SELECT * FROM projects WHERE id = ?').get(projectInfo.lastInsertRowid);
    const idea = serializeIdea(getIdea(existing.id));
    return { idea, project };
  })();

  return res.status(201).json({ success: true, data: result });
});

module.exports = router;
