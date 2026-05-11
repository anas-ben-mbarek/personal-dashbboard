const express = require('express');
const db = require('../db');
const { fail } = require('../middleware/validate');
const { nowSql } = require('../lib/formatters');
const { validateOptionalUrl } = require('../lib/safeUrl');

const router = express.Router();

const STATUSES = ['Lead', 'Active', 'Paused', 'Archived'];

function nullableText(value) {
  if (value === undefined || value === null) return null;
  const text = String(value).trim();
  return text || null;
}

function clientPayload(body, existing = {}) {
  const websiteResult = body.website !== undefined ? validateOptionalUrl(body.website, 'website') : null;
  const website = body.website !== undefined
    ? websiteResult.error ? '__INVALID_URL__' : websiteResult.value
    : existing.website || null;
  return {
    name: body.name !== undefined ? String(body.name).trim() : existing.name,
    company: body.company !== undefined ? nullableText(body.company) : existing.company || null,
    email: body.email !== undefined ? nullableText(body.email) : existing.email || null,
    phone: body.phone !== undefined ? nullableText(body.phone) : existing.phone || null,
    website,
    status: body.status !== undefined ? body.status : existing.status || 'Active',
    notes: body.notes !== undefined ? nullableText(body.notes) : existing.notes || null
  };
}

function validateClientPayload(payload) {
  if (!payload.name) return 'name is required';
  if (!STATUSES.includes(payload.status)) return `status must be one of: ${STATUSES.join(', ')}`;
  if (payload.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.email)) return 'email must be valid';
  if (payload.website && !validateOptionalUrl(payload.website, 'website').value) return 'website must be a valid http or https URL';
  return null;
}

function getClient(id) {
  return db.prepare('SELECT * FROM clients WHERE id = ? AND archived_at IS NULL').get(id);
}

function duplicateNameExists(name, exceptId = null) {
  const row = exceptId
    ? db.prepare('SELECT id FROM clients WHERE lower(name) = lower(?) AND id != ?').get(name, exceptId)
    : db.prepare('SELECT id FROM clients WHERE lower(name) = lower(?)').get(name);
  return Boolean(row);
}

function hydrateClient(client) {
  if (!client) return null;
  const projects = db
    .prepare(`
      SELECT id, name, status, priority, category, deadline, revenue
      FROM projects
      WHERE archived_at IS NULL AND client_id = ?
      ORDER BY
        CASE status WHEN 'Blocked' THEN 1 WHEN 'In Progress' THEN 2 WHEN 'Planning' THEN 3 ELSE 4 END,
        deadline IS NULL,
        deadline ASC,
        id DESC
    `)
    .all(client.id);

  return {
    ...client,
    projects,
    project_count: projects.length,
    active_project_count: projects.filter((project) => !['Done', 'Cancelled'].includes(project.status)).length
  };
}

router.get('/', (req, res) => {
  const includeArchived = req.query.archived === 'true';
  const where = includeArchived ? [] : ['c.archived_at IS NULL'];
  const params = {};

  if (req.query.status) {
    where.push('c.status = @status');
    params.status = req.query.status;
  }

  const rows = db
    .prepare(`
      SELECT
        c.*,
        COUNT(p.id) AS project_count,
        SUM(CASE WHEN p.status NOT IN ('Done','Cancelled') THEN 1 ELSE 0 END) AS active_project_count
      FROM clients c
      LEFT JOIN projects p ON p.client_id = c.id AND p.archived_at IS NULL
      ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
      GROUP BY c.id
      ORDER BY c.updated_at DESC, c.id DESC
    `)
    .all(params)
    .map((client) => ({
      ...client,
      project_count: client.project_count || 0,
      active_project_count: client.active_project_count || 0
    }));

  res.json({ success: true, data: rows });
});

router.get('/:id', (req, res) => {
  const client = hydrateClient(getClient(req.params.id));
  if (!client) return fail(res, 'Client not found', 404);
  return res.json({ success: true, data: client });
});

router.post('/', (req, res) => {
  const payload = clientPayload(req.body);
  const error = validateClientPayload(payload);
  if (error) return fail(res, error);
  if (duplicateNameExists(payload.name)) return fail(res, 'client name already exists');

  const info = db
    .prepare(`
      INSERT INTO clients (name, company, email, phone, website, status, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `)
    .run(payload.name, payload.company, payload.email, payload.phone, payload.website, payload.status, payload.notes);

  return res.status(201).json({ success: true, data: hydrateClient(getClient(info.lastInsertRowid)) });
});

router.put('/:id', (req, res) => {
  const existing = getClient(req.params.id);
  if (!existing) return fail(res, 'Client not found', 404);

  const payload = clientPayload(req.body, existing);
  const error = validateClientPayload(payload);
  if (error) return fail(res, error);
  if (duplicateNameExists(payload.name, req.params.id)) return fail(res, 'client name already exists');

  db.prepare(`
    UPDATE clients
    SET name = ?,
        company = ?,
        email = ?,
        phone = ?,
        website = ?,
        status = ?,
        notes = ?,
        updated_at = ?
    WHERE id = ?
  `).run(
    payload.name,
    payload.company,
    payload.email,
    payload.phone,
    payload.website,
    payload.status,
    payload.notes,
    nowSql(),
    req.params.id
  );

  return res.json({ success: true, data: hydrateClient(getClient(req.params.id)) });
});

router.delete('/:id', (req, res) => {
  const existing = getClient(req.params.id);
  if (!existing) return fail(res, 'Client not found', 404);

  const archivedAt = nowSql();
  db.transaction(() => {
    db.prepare("UPDATE clients SET status = 'Archived', archived_at = ?, updated_at = ? WHERE id = ?").run(
      archivedAt,
      archivedAt,
      req.params.id
    );
    db.prepare('UPDATE projects SET client_id = NULL WHERE client_id = ?').run(req.params.id);
  })();

  return res.json({ success: true, data: { id: Number(req.params.id), archived_at: archivedAt } });
});

module.exports = router;
