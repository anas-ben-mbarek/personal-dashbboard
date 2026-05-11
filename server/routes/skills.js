const express = require('express');
const db = require('../db');
const { fail } = require('../middleware/validate');

const router = express.Router();

const CATEGORIES = ['Frontend', 'Backend', 'DevOps', 'Design', 'Mobile', 'Soft Skills', 'Languages', 'Tools', 'Other'];
const LEVELS = ['Beginner', 'Intermediate', 'Advanced', 'Expert'];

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

function getSkill(id) {
  return db
    .prepare(`
      SELECT s.*, lt.name AS source_topic_name
      FROM skills s
      LEFT JOIN learning_topics lt ON lt.id = s.source_topic_id AND lt.deleted_at IS NULL
      WHERE s.id = ?
    `)
    .get(id);
}

function projectLinks(skillId) {
  return db
    .prepare(`
      SELECT p.id, p.name, p.status
      FROM skill_projects sp
      JOIN projects p ON p.id = sp.project_id
      WHERE sp.skill_id = ?
        AND p.archived_at IS NULL
      ORDER BY p.name COLLATE NOCASE ASC
    `)
    .all(skillId);
}

function isReviewNeeded(skill) {
  if (!skill.last_used_date) return true;
  const row = db
    .prepare("SELECT date(?) <= date('now', '-90 days') AS needed")
    .get(skill.last_used_date);
  return Boolean(row.needed);
}

function hydrateSkill(skill) {
  if (!skill) return null;
  const projects = projectLinks(skill.id);
  return {
    ...skill,
    review_needed: isReviewNeeded(skill),
    linked_projects_count: projects.length,
    projects
  };
}

function attachSkillExtras(skills) {
  if (!skills.length) return skills;
  const ids = skills.map((skill) => skill.id);
  const placeholders = ids.map(() => '?').join(',');
  const rows = db
    .prepare(`
      SELECT sp.skill_id, p.id, p.name, p.status
      FROM skill_projects sp
      JOIN projects p ON p.id = sp.project_id
      WHERE p.archived_at IS NULL
        AND sp.skill_id IN (${placeholders})
      ORDER BY p.name COLLATE NOCASE ASC
    `)
    .all(...ids);
  const projectsBySkill = rows.reduce((map, row) => {
    if (!map.has(row.skill_id)) map.set(row.skill_id, []);
    map.get(row.skill_id).push({ id: row.id, name: row.name, status: row.status });
    return map;
  }, new Map());

  return skills.map((skill) => {
    const projects = projectsBySkill.get(skill.id) || [];
    return {
      ...skill,
      review_needed: isReviewNeeded(skill),
      linked_projects_count: projects.length,
      projects
    };
  });
}

function payloadFromBody(body, existing = {}) {
  return {
    name: body.name !== undefined ? String(body.name).trim() : existing.name,
    category: body.category !== undefined ? body.category : existing.category || 'Other',
    level: body.level !== undefined ? body.level : existing.level || 'Beginner',
    acquired_date:
      body.acquired_date !== undefined ? nullableText(body.acquired_date) : existing.acquired_date || todayIso(),
    last_used_date:
      body.last_used_date !== undefined ? nullableText(body.last_used_date) : existing.last_used_date || null,
    source_topic_id:
      body.source_topic_id !== undefined ? nullableId(body.source_topic_id) : existing.source_topic_id ?? null
  };
}

function validatePayload(payload) {
  if (!payload.name) return 'name is required';
  if (!CATEGORIES.includes(payload.category)) return `category must be one of: ${CATEGORIES.join(', ')}`;
  if (!LEVELS.includes(payload.level)) return `level must be one of: ${LEVELS.join(', ')}`;
  if (!isDate(payload.acquired_date)) return 'acquired_date must be YYYY-MM-DD';
  if (!isDate(payload.last_used_date)) return 'last_used_date must be YYYY-MM-DD';
  if (payload.source_topic_id) {
    const topic = db
      .prepare('SELECT id FROM learning_topics WHERE id = ? AND deleted_at IS NULL')
      .get(payload.source_topic_id);
    if (!topic) return 'source_topic_id is invalid';
  }
  return null;
}

router.get('/stats', (req, res) => {
  const byLevel = db
    .prepare(`
      SELECT level AS name, COUNT(*) AS amount
      FROM skills
      GROUP BY level
      ORDER BY CASE level
        WHEN 'Expert' THEN 1
        WHEN 'Advanced' THEN 2
        WHEN 'Intermediate' THEN 3
        ELSE 4
      END
    `)
    .all();

  const recentlyAcquired = attachSkillExtras(
    db
      .prepare(`
        SELECT s.*, lt.name AS source_topic_name
        FROM skills s
        LEFT JOIN learning_topics lt ON lt.id = s.source_topic_id AND lt.deleted_at IS NULL
        ORDER BY s.acquired_date DESC, s.created_at DESC, s.id DESC
        LIMIT 5
      `)
      .all()
  );

  const usedInActiveProjects = db
    .prepare(`
      SELECT DISTINCT s.*, lt.name AS source_topic_name, p.id AS project_id, p.name AS project_name
      FROM skills s
      JOIN skill_projects sp ON sp.skill_id = s.id
      JOIN projects p ON p.id = sp.project_id
      LEFT JOIN learning_topics lt ON lt.id = s.source_topic_id AND lt.deleted_at IS NULL
      WHERE p.archived_at IS NULL
        AND p.status = 'In Progress'
      ORDER BY s.name COLLATE NOCASE ASC
    `)
    .all();

  res.json({ success: true, data: { byLevel, recentlyAcquired, usedInActiveProjects } });
});

router.get('/', (req, res) => {
  const where = ['1 = 1'];
  const params = {};
  addInFilter(where, params, 'level', 's.level', req.query.level);
  addInFilter(where, params, 'category', 's.category', req.query.category);
  if (req.query.review_needed === '1' || req.query.review_needed === 'true') {
    where.push("(s.last_used_date IS NULL OR date(s.last_used_date) <= date('now', '-90 days'))");
  }

  const rows = db
    .prepare(`
      SELECT s.*, lt.name AS source_topic_name
      FROM skills s
      LEFT JOIN learning_topics lt ON lt.id = s.source_topic_id AND lt.deleted_at IS NULL
      WHERE ${where.join(' AND ')}
      ORDER BY s.category ASC,
        CASE s.level
          WHEN 'Expert' THEN 1
          WHEN 'Advanced' THEN 2
          WHEN 'Intermediate' THEN 3
          ELSE 4
        END,
        s.name COLLATE NOCASE ASC
    `)
    .all(params);

  return res.json({ success: true, data: attachSkillExtras(rows) });
});

router.post('/', (req, res) => {
  const payload = payloadFromBody(req.body);
  const error = validatePayload(payload);
  if (error) return fail(res, error);

  const info = db
    .prepare(`
      INSERT INTO skills (name, category, level, acquired_date, last_used_date, source_topic_id)
      VALUES (?, ?, ?, ?, ?, ?)
    `)
    .run(
      payload.name,
      payload.category,
      payload.level,
      payload.acquired_date,
      payload.last_used_date,
      payload.source_topic_id
    );

  return res.status(201).json({ success: true, data: hydrateSkill(getSkill(info.lastInsertRowid)) });
});

router.put('/:id', (req, res) => {
  const existing = getSkill(req.params.id);
  if (!existing) return fail(res, 'Skill not found', 404);

  const payload = payloadFromBody(req.body, existing);
  const error = validatePayload(payload);
  if (error) return fail(res, error);

  db.prepare(`
    UPDATE skills
    SET name = ?,
        category = ?,
        level = ?,
        acquired_date = ?,
        last_used_date = ?,
        source_topic_id = ?
    WHERE id = ?
  `).run(
    payload.name,
    payload.category,
    payload.level,
    payload.acquired_date,
    payload.last_used_date,
    payload.source_topic_id,
    req.params.id
  );

  return res.json({ success: true, data: hydrateSkill(getSkill(req.params.id)) });
});

router.delete('/:id', (req, res) => {
  const existing = getSkill(req.params.id);
  if (!existing) return fail(res, 'Skill not found', 404);
  db.transaction(() => {
    db.prepare('DELETE FROM skill_projects WHERE skill_id = ?').run(req.params.id);
    db.prepare('DELETE FROM skills WHERE id = ?').run(req.params.id);
  })();
  return res.json({ success: true, data: { id: Number(req.params.id) } });
});

router.post('/:id/projects', (req, res) => {
  const existing = getSkill(req.params.id);
  if (!existing) return fail(res, 'Skill not found', 404);
  const projectId = nullableId(req.body.project_id);
  if (!projectId) return fail(res, 'project_id is required');
  const project = db
    .prepare('SELECT id FROM projects WHERE id = ? AND archived_at IS NULL')
    .get(projectId);
  if (!project) return fail(res, 'project_id is invalid');

  db.transaction(() => {
    db.prepare('INSERT OR IGNORE INTO skill_projects (skill_id, project_id) VALUES (?, ?)').run(
      req.params.id,
      projectId
    );
    db.prepare('UPDATE skills SET last_used_date = ? WHERE id = ?').run(todayIso(), req.params.id);
  })();

  return res.status(201).json({ success: true, data: hydrateSkill(getSkill(req.params.id)) });
});

router.delete('/:id/projects/:projectId', (req, res) => {
  const existing = getSkill(req.params.id);
  if (!existing) return fail(res, 'Skill not found', 404);
  db.prepare('DELETE FROM skill_projects WHERE skill_id = ? AND project_id = ?').run(
    req.params.id,
    req.params.projectId
  );
  return res.json({ success: true, data: hydrateSkill(getSkill(req.params.id)) });
});

module.exports = router;
