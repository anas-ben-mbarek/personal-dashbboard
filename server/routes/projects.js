const express = require('express');
const db = require('../db');
const { fail } = require('../middleware/validate');
const { nowSql } = require('../lib/formatters');
const { validateOptionalUrl } = require('../lib/safeUrl');

const router = express.Router();

const STATUSES = ['Planning', 'In Progress', 'Blocked', 'On Hold', 'Done', 'Cancelled'];
const PRIORITIES = ['Low', 'Medium', 'High', 'Critical'];
const CATEGORIES = ['Freelance', 'Personal', 'Open Source', 'Learning Project'];

function isDate(value) {
  return !value || /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function nullableText(value) {
  if (value === undefined || value === null) return null;
  const text = String(value).trim();
  return text || null;
}

function normalizeRevenue(value) {
  if (value === undefined || value === null || value === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function normalizeId(value) {
  if (value === undefined || value === null || value === '') return null;
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

function clientExists(id) {
  if (!id) return true;
  return Boolean(db.prepare('SELECT id FROM clients WHERE id = ? AND archived_at IS NULL').get(id));
}

function clientNameFor(id) {
  if (!id) return null;
  return db.prepare('SELECT name FROM clients WHERE id = ? AND archived_at IS NULL').get(id)?.name || null;
}

function projectSelect(whereClause) {
  return `
    SELECT
      p.*,
      c.name AS linked_client_name,
      c.company AS client_company,
      c.email AS client_email
    FROM projects p
    LEFT JOIN clients c ON c.id = p.client_id AND c.archived_at IS NULL
    WHERE ${whereClause}
  `;
}

function formatProject(row) {
  if (!row) return null;
  const { linked_client_name: linkedClientName, client_company: clientCompany, client_email: clientEmail, ...project } = row;
  return {
    ...project,
    client_name: linkedClientName || project.client_name,
    client: project.client_id
      ? {
          id: project.client_id,
          name: linkedClientName || project.client_name,
          company: clientCompany,
          email: clientEmail
        }
      : null
  };
}

function getProject(id) {
  return formatProject(
    db
      .prepare(projectSelect('p.id = ? AND p.archived_at IS NULL'))
      .get(id)
  );
}

function projectExists(id) {
  return Boolean(getProject(id));
}

function projectPayload(body, existing = {}) {
  const repoUrlResult = body.repo_url !== undefined ? validateOptionalUrl(body.repo_url, 'repo_url') : null;
  const liveUrlResult = body.live_url !== undefined ? validateOptionalUrl(body.live_url, 'live_url') : null;
  const payload = {
    name: body.name !== undefined ? String(body.name).trim() : existing.name,
    description: body.description !== undefined ? nullableText(body.description) : existing.description || null,
    status: body.status !== undefined ? body.status : existing.status || 'Planning',
    priority: body.priority !== undefined ? body.priority : existing.priority || 'Medium',
    category: body.category !== undefined ? body.category : existing.category || 'Personal',
    client_id: body.client_id !== undefined ? normalizeId(body.client_id) : existing.client_id || null,
    client_name: body.client_name !== undefined ? nullableText(body.client_name) : existing.client_name || null,
    revenue: body.revenue !== undefined ? normalizeRevenue(body.revenue) : existing.revenue ?? null,
    start_date: body.start_date !== undefined ? nullableText(body.start_date) : existing.start_date || null,
    deadline: body.deadline !== undefined ? nullableText(body.deadline) : existing.deadline || null,
    repo_url: body.repo_url !== undefined
      ? repoUrlResult.error ? '__INVALID_URL__' : repoUrlResult.value
      : existing.repo_url || null,
    live_url: body.live_url !== undefined
      ? liveUrlResult.error ? '__INVALID_URL__' : liveUrlResult.value
      : existing.live_url || null
  };

  return payload;
}

function validateProjectPayload(payload) {
  if (!payload.name) return 'name is required';
  if (!STATUSES.includes(payload.status)) return `status must be one of: ${STATUSES.join(', ')}`;
  if (!PRIORITIES.includes(payload.priority)) return `priority must be one of: ${PRIORITIES.join(', ')}`;
  if (!CATEGORIES.includes(payload.category)) return `category must be one of: ${CATEGORIES.join(', ')}`;
  if (payload.client_id && !clientExists(payload.client_id)) return 'client not found';
  if (payload.revenue !== null && !Number.isFinite(payload.revenue)) return 'revenue must be a number';
  if (!isDate(payload.start_date)) return 'start_date must be YYYY-MM-DD';
  if (!isDate(payload.deadline)) return 'deadline must be YYYY-MM-DD';
  if (payload.repo_url && !validateOptionalUrl(payload.repo_url, 'repo_url').value) return 'repo_url must be a valid http or https URL';
  if (payload.live_url && !validateOptionalUrl(payload.live_url, 'live_url').value) return 'live_url must be a valid http or https URL';
  return null;
}

function activeTagsFor(projectId) {
  return db
    .prepare(`
      SELECT id, tag
      FROM project_tags
      WHERE project_id = ? AND deleted_at IS NULL
      ORDER BY tag COLLATE NOCASE ASC
    `)
    .all(projectId);
}

function attachTags(projects) {
  if (!projects.length) return projects;
  const ids = projects.map((project) => project.id);
  const placeholders = ids.map(() => '?').join(',');
  const tags = db
    .prepare(`
      SELECT project_id, tag
      FROM project_tags
      WHERE deleted_at IS NULL AND project_id IN (${placeholders})
      ORDER BY tag COLLATE NOCASE ASC
    `)
    .all(...ids);
  const byProject = tags.reduce((map, row) => {
    if (!map.has(row.project_id)) map.set(row.project_id, []);
    map.get(row.project_id).push(row.tag);
    return map;
  }, new Map());
  return projects.map((project) => ({ ...formatProject(project), tags: byProject.get(project.id) || [] }));
}

function replaceTags(projectId, tags) {
  const cleaned = [...new Set((tags || []).map((tag) => String(tag).trim()).filter(Boolean))];
  db.prepare('UPDATE project_tags SET deleted_at = ? WHERE project_id = ? AND deleted_at IS NULL').run(
    nowSql(),
    projectId
  );
  const insert = db.prepare('INSERT INTO project_tags (project_id, tag) VALUES (?, ?)');
  cleaned.forEach((tag) => insert.run(projectId, tag));
}

function hydrateProject(project) {
  if (!project) return null;
  const milestones = db
    .prepare(`
      SELECT *
      FROM project_milestones
      WHERE project_id = ? AND deleted_at IS NULL
      ORDER BY status ASC, due_date IS NULL, due_date ASC, created_at ASC
    `)
    .all(project.id);
  const statusLog = db
    .prepare(`
      SELECT *
      FROM project_status_log
      WHERE project_id = ?
      ORDER BY changed_at DESC, id DESC
    `)
    .all(project.id);
  const focus = db
    .prepare(`
      SELECT COUNT(*) AS sessions, COALESCE(SUM(duration), 0) AS minutes
      FROM pomodoro_sessions
      WHERE completed = 1
        AND deleted_at IS NULL
        AND type = 'focus'
        AND project_id = ?
    `)
    .get(project.id);
  const recentSessions = db
    .prepare(`
      SELECT *
      FROM pomodoro_sessions
      WHERE completed = 1 AND deleted_at IS NULL AND project_id = ?
      ORDER BY started_at DESC, id DESC
      LIMIT 10
    `)
    .all(project.id);

  return {
    ...project,
    tags: activeTagsFor(project.id).map((row) => row.tag),
    milestones,
    status_log: statusLog,
    pomodoro: {
      sessions: focus.sessions,
      minutes: focus.minutes,
      hours: Number((focus.minutes / 60).toFixed(1)),
      recent_sessions: recentSessions
    }
  };
}

function addInFilter(where, params, key, column, value) {
  const values = String(value || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  if (!values.length) return;
  const placeholders = values.map((_, index) => `@${key}${index}`).join(',');
  values.forEach((item, index) => {
    params[`${key}${index}`] = item;
  });
  where.push(`${column} IN (${placeholders})`);
}

router.get('/stats', (req, res) => {
  const summary = db
    .prepare(`
      SELECT
        SUM(CASE WHEN status NOT IN ('Done','Cancelled') THEN 1 ELSE 0 END) AS active,
        SUM(CASE WHEN status = 'Blocked' THEN 1 ELSE 0 END) AS blocked,
        SUM(CASE WHEN deadline IS NOT NULL
                  AND deadline < date('now')
                  AND status NOT IN ('Done','Cancelled') THEN 1 ELSE 0 END) AS overdue
      FROM projects
      WHERE archived_at IS NULL
    `)
    .get();

  const doneThisMonth = db
    .prepare(`
      SELECT COUNT(DISTINCT project_id) AS count
      FROM project_status_log
      WHERE to_status = 'Done'
        AND date(changed_at) >= date('now', 'start of month')
        AND date(changed_at) < date('now', 'start of month', '+1 month')
    `)
    .get().count;

  const blockedProjects = attachTags(
    db
      .prepare(`
        ${projectSelect("p.archived_at IS NULL AND p.status = 'Blocked'")}
        ORDER BY p.deadline IS NULL, p.deadline ASC, p.created_at DESC
      `)
      .all()
  );

  const overdueProjects = attachTags(
    db
      .prepare(`
        ${projectSelect(`
          p.archived_at IS NULL
          AND p.deadline IS NOT NULL
          AND p.deadline < date('now')
          AND p.status NOT IN ('Done','Cancelled')
        `)}
        ORDER BY p.deadline ASC
      `)
      .all()
  );

  const upcomingDeadlines = attachTags(
    db
      .prepare(`
        ${projectSelect(`
          p.archived_at IS NULL
          AND p.deadline IS NOT NULL
          AND p.deadline BETWEEN date('now') AND date('now', '+7 days')
          AND p.status NOT IN ('Done','Cancelled')
        `)}
        ORDER BY p.deadline ASC
      `)
      .all()
  );

  const timeByProject = db
    .prepare(`
      SELECT p.name, COALESCE(SUM(s.duration), 0) AS amount
      FROM pomodoro_sessions s
      JOIN projects p ON p.id = s.project_id
      WHERE s.completed = 1
        AND s.deleted_at IS NULL
        AND s.type = 'focus'
        AND p.archived_at IS NULL
      GROUP BY p.id, p.name
      ORDER BY amount DESC
      LIMIT 8
    `)
    .all();

  const statusDistribution = db
    .prepare(`
      SELECT status AS name, COUNT(*) AS amount
      FROM projects
      WHERE archived_at IS NULL
      GROUP BY status
      ORDER BY amount DESC
    `)
    .all();

  const revenue = db
    .prepare(`
      SELECT COALESCE(SUM(revenue), 0) AS total
      FROM projects
      WHERE archived_at IS NULL
        AND category = 'Freelance'
    `)
    .get().total;

  res.json({
    success: true,
    data: {
      summary: {
        active: summary.active || 0,
        blocked: summary.blocked || 0,
        doneThisMonth,
        overdue: summary.overdue || 0
      },
      blockedProjects,
      overdueProjects,
      upcomingDeadlines,
      timeByProject,
      revenue,
      statusDistribution
    }
  });
});

router.get('/', (req, res) => {
  const where = ['p.archived_at IS NULL'];
  const params = {};

  addInFilter(where, params, 'status', 'p.status', req.query.status);
  addInFilter(where, params, 'category', 'p.category', req.query.category);
  addInFilter(where, params, 'priority', 'p.priority', req.query.priority);
  if (req.query.client_id) {
    const clientId = normalizeId(req.query.client_id);
    if (!clientId) return fail(res, 'client_id must be a positive integer');
    where.push('p.client_id = @clientId');
    params.clientId = clientId;
  }

  if (req.query.tag) {
    const values = String(req.query.tag)
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
    if (values.length) {
      const placeholders = values.map((_, index) => `@tag${index}`).join(',');
      values.forEach((item, index) => {
        params[`tag${index}`] = item;
      });
      where.push(`
        EXISTS (
          SELECT 1
          FROM project_tags pt
          WHERE pt.project_id = p.id
            AND pt.deleted_at IS NULL
            AND pt.tag IN (${placeholders})
        )
      `);
    }
  }

  const sort = {
    deadline: 'p.deadline IS NULL ASC, p.deadline ASC, p.id DESC',
    priority:
      "CASE p.priority WHEN 'Critical' THEN 1 WHEN 'High' THEN 2 WHEN 'Medium' THEN 3 ELSE 4 END ASC, p.deadline IS NULL ASC, p.deadline ASC",
    created: 'p.created_at DESC, p.id DESC'
  }[req.query.sort || 'created'];

  const rows = db
    .prepare(`
      ${projectSelect(where.join(' AND '))}
      ORDER BY ${sort}
    `)
    .all(params);

  res.json({ success: true, data: attachTags(rows) });
});

router.post('/', (req, res) => {
  const payload = projectPayload(req.body);
  const error = validateProjectPayload(payload);
  if (error) return fail(res, error);
  const clientName = payload.client_id ? clientNameFor(payload.client_id) : payload.client_name;

  const project = db.transaction(() => {
    const info = db
      .prepare(`
        INSERT INTO projects
          (name, description, status, priority, category, client_id, client_name, revenue,
           start_date, deadline, repo_url, live_url)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        payload.name,
        payload.description,
        payload.status,
        payload.priority,
        payload.category,
        payload.client_id,
        clientName,
        payload.revenue,
        payload.start_date,
        payload.deadline,
        payload.repo_url,
        payload.live_url
      );
    const id = info.lastInsertRowid;
    db.prepare('INSERT INTO project_status_log (project_id, from_status, to_status) VALUES (?, ?, ?)').run(
      id,
      null,
      payload.status
    );
    if (Array.isArray(req.body.tags)) replaceTags(id, req.body.tags);
    return hydrateProject(getProject(id));
  })();

  return res.status(201).json({ success: true, data: project });
});

router.put('/:id', (req, res) => {
  const existing = getProject(req.params.id);
  if (!existing) return fail(res, 'Project not found', 404);

  const payload = projectPayload(req.body, existing);
  const error = validateProjectPayload(payload);
  if (error) return fail(res, error);
  const clientName = payload.client_id ? clientNameFor(payload.client_id) : payload.client_name;

  const project = db.transaction(() => {
    db.prepare(`
      UPDATE projects
      SET name = ?,
          description = ?,
          status = ?,
          priority = ?,
          category = ?,
          client_id = ?,
          client_name = ?,
          revenue = ?,
          start_date = ?,
          deadline = ?,
          repo_url = ?,
          live_url = ?
      WHERE id = ?
    `).run(
      payload.name,
      payload.description,
      payload.status,
      payload.priority,
      payload.category,
      payload.client_id,
      clientName,
      payload.revenue,
      payload.start_date,
      payload.deadline,
      payload.repo_url,
      payload.live_url,
      req.params.id
    );

    if (payload.status !== existing.status) {
      db.prepare('INSERT INTO project_status_log (project_id, from_status, to_status) VALUES (?, ?, ?)').run(
        req.params.id,
        existing.status,
        payload.status
      );
    }

    if (Array.isArray(req.body.tags)) replaceTags(req.params.id, req.body.tags);

    return hydrateProject(getProject(req.params.id));
  })();

  return res.json({ success: true, data: project });
});

router.delete('/:id', (req, res) => {
  const existing = getProject(req.params.id);
  if (!existing) return fail(res, 'Project not found', 404);

  const archivedAt = nowSql();
  db.prepare('UPDATE projects SET archived_at = ? WHERE id = ?').run(archivedAt, req.params.id);
  return res.json({ success: true, data: { id: Number(req.params.id), archived_at: archivedAt } });
});

router.get('/:id', (req, res) => {
  const project = hydrateProject(getProject(req.params.id));
  if (!project) return fail(res, 'Project not found', 404);
  return res.json({ success: true, data: project });
});

router.get('/:id/milestones', (req, res) => {
  if (!projectExists(req.params.id)) return fail(res, 'Project not found', 404);
  const milestones = db
    .prepare(`
      SELECT *
      FROM project_milestones
      WHERE project_id = ? AND deleted_at IS NULL
      ORDER BY status ASC, due_date IS NULL, due_date ASC, created_at ASC
    `)
    .all(req.params.id);
  return res.json({ success: true, data: milestones });
});

router.post('/:id/milestones', (req, res) => {
  if (!projectExists(req.params.id)) return fail(res, 'Project not found', 404);
  const title = nullableText(req.body.title);
  const dueDate = nullableText(req.body.due_date);
  if (!title) return fail(res, 'title is required');
  if (!isDate(dueDate)) return fail(res, 'due_date must be YYYY-MM-DD');

  const info = db
    .prepare('INSERT INTO project_milestones (project_id, title, due_date) VALUES (?, ?, ?)')
    .run(req.params.id, title, dueDate);
  const milestone = db.prepare('SELECT * FROM project_milestones WHERE id = ?').get(info.lastInsertRowid);
  return res.status(201).json({ success: true, data: milestone });
});

router.put('/milestones/:id', (req, res) => {
  const existing = db
    .prepare('SELECT * FROM project_milestones WHERE id = ? AND deleted_at IS NULL')
    .get(req.params.id);
  if (!existing) return fail(res, 'Milestone not found', 404);

  const title = req.body.title !== undefined ? nullableText(req.body.title) : existing.title;
  const dueDate = req.body.due_date !== undefined ? nullableText(req.body.due_date) : existing.due_date;
  const status = req.body.status !== undefined ? req.body.status : existing.status;
  if (!title) return fail(res, 'title is required');
  if (!['pending', 'done'].includes(status)) return fail(res, 'status must be pending or done');
  if (!isDate(dueDate)) return fail(res, 'due_date must be YYYY-MM-DD');

  db.prepare('UPDATE project_milestones SET title = ?, status = ?, due_date = ? WHERE id = ?').run(
    title,
    status,
    dueDate,
    req.params.id
  );
  const milestone = db.prepare('SELECT * FROM project_milestones WHERE id = ?').get(req.params.id);
  return res.json({ success: true, data: milestone });
});

router.delete('/milestones/:id', (req, res) => {
  const existing = db
    .prepare('SELECT * FROM project_milestones WHERE id = ? AND deleted_at IS NULL')
    .get(req.params.id);
  if (!existing) return fail(res, 'Milestone not found', 404);

  const deletedAt = nowSql();
  db.prepare('UPDATE project_milestones SET deleted_at = ? WHERE id = ?').run(deletedAt, req.params.id);
  return res.json({ success: true, data: { id: Number(req.params.id), deleted_at: deletedAt } });
});

router.get('/:id/sessions', (req, res) => {
  if (!projectExists(req.params.id)) return fail(res, 'Project not found', 404);
  const rows = db
    .prepare(`
      SELECT *
      FROM pomodoro_sessions
      WHERE completed = 1 AND deleted_at IS NULL AND project_id = ?
      ORDER BY started_at DESC, id DESC
      LIMIT 50
    `)
    .all(req.params.id);
  return res.json({ success: true, data: rows });
});

module.exports = router;
