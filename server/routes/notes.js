const express = require('express');
const db = require('../db');
const { fail } = require('../middleware/validate');
const { normalizeBoolean, nowSql } = require('../lib/formatters');

const router = express.Router();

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

function getInboxFolderId() {
  db.prepare("INSERT OR IGNORE INTO note_folders (name) VALUES ('Inbox')").run();
  return db.prepare("SELECT id FROM note_folders WHERE name = 'Inbox'").get().id;
}

function folderExists(id) {
  if (!id) return true;
  return Boolean(db.prepare('SELECT id FROM note_folders WHERE id = ?').get(id));
}

function projectExists(id) {
  if (!id) return true;
  return Boolean(db.prepare('SELECT id FROM projects WHERE id = ? AND archived_at IS NULL').get(id));
}

function getNoteRow(id) {
  return db
    .prepare(`
      SELECT n.*, f.name AS folder_name, p.name AS project_name
      FROM notes n
      LEFT JOIN note_folders f ON f.id = n.folder_id
      LEFT JOIN projects p ON p.id = n.project_id
      WHERE n.id = ? AND n.deleted_at IS NULL
    `)
    .get(id);
}

function noteTags(noteId) {
  return db
    .prepare(`
      SELECT id, tag
      FROM note_tags
      WHERE note_id = ?
      ORDER BY tag COLLATE NOCASE ASC, id ASC
    `)
    .all(noteId);
}

function hydrateNote(note) {
  if (!note) return null;
  return { ...note, tags: noteTags(note.id) };
}

function attachTags(notes) {
  if (!notes.length) return notes;
  const ids = notes.map((note) => note.id);
  const placeholders = ids.map(() => '?').join(',');
  const tags = db
    .prepare(`
      SELECT id, note_id, tag
      FROM note_tags
      WHERE note_id IN (${placeholders})
      ORDER BY tag COLLATE NOCASE ASC, id ASC
    `)
    .all(...ids);
  const byNote = tags.reduce((map, tag) => {
    if (!map.has(tag.note_id)) map.set(tag.note_id, []);
    map.get(tag.note_id).push({ id: tag.id, tag: tag.tag });
    return map;
  }, new Map());
  return notes.map((note) => ({ ...note, tags: byNote.get(note.id) || [] }));
}

function payloadFromBody(body, existing = {}) {
  const folderId =
    body.folder_id !== undefined
      ? nullableId(body.folder_id)
      : existing.folder_id !== undefined
        ? existing.folder_id
        : getInboxFolderId();
  return {
    title:
      body.title !== undefined
        ? String(body.title || '').trim() || 'Untitled Note'
        : existing.title || 'Untitled Note',
    content: body.content !== undefined ? String(body.content || '') : existing.content || '',
    folder_id: folderId,
    project_id: body.project_id !== undefined ? nullableId(body.project_id) : existing.project_id ?? null,
    pinned: body.pinned !== undefined ? normalizeBoolean(body.pinned) : existing.pinned || 0
  };
}

function validatePayload(payload) {
  if (!payload.title) return 'title is required';
  if (!folderExists(payload.folder_id)) return 'folder_id is invalid';
  if (!projectExists(payload.project_id)) return 'project_id is invalid';
  return null;
}

router.get('/folders', (req, res) => {
  const rows = db
    .prepare(`
      SELECT f.*,
             COUNT(n.id) AS note_count
      FROM note_folders f
      LEFT JOIN notes n ON n.folder_id = f.id AND n.deleted_at IS NULL
      GROUP BY f.id
      ORDER BY f.name = 'Inbox' DESC, f.name COLLATE NOCASE ASC
    `)
    .all();
  return res.json({ success: true, data: rows });
});

router.post('/folders', (req, res) => {
  const name = String(req.body.name || '').trim();
  if (!name) return fail(res, 'name is required');
  try {
    const info = db.prepare('INSERT INTO note_folders (name) VALUES (?)').run(name);
    const folder = db.prepare('SELECT *, 0 AS note_count FROM note_folders WHERE id = ?').get(info.lastInsertRowid);
    return res.status(201).json({ success: true, data: folder });
  } catch (error) {
    if (/UNIQUE constraint failed/i.test(error.message)) return fail(res, 'folder name already exists');
    throw error;
  }
});

router.delete('/folders/:id', (req, res) => {
  const existing = db.prepare('SELECT * FROM note_folders WHERE id = ?').get(req.params.id);
  if (!existing) return fail(res, 'Folder not found', 404);
  if (existing.name === 'Inbox') return fail(res, 'Inbox cannot be deleted');
  const count = db
    .prepare('SELECT COUNT(*) AS count FROM notes WHERE folder_id = ? AND deleted_at IS NULL')
    .get(req.params.id).count;
  if (count > 0) return fail(res, 'Folder must be empty before it can be deleted');
  db.prepare('DELETE FROM note_folders WHERE id = ?').run(req.params.id);
  return res.json({ success: true, data: { id: Number(req.params.id) } });
});

router.get('/by-project/:projectId', (req, res) => {
  const projectId = nullableId(req.params.projectId);
  if (!projectId || !projectExists(projectId)) return fail(res, 'Project not found', 404);
  const rows = db
    .prepare(`
      SELECT n.*, f.name AS folder_name, p.name AS project_name
      FROM notes n
      LEFT JOIN note_folders f ON f.id = n.folder_id
      LEFT JOIN projects p ON p.id = n.project_id
      WHERE n.deleted_at IS NULL
        AND n.project_id = ?
      ORDER BY n.pinned DESC, n.updated_at DESC, n.id DESC
    `)
    .all(projectId);
  return res.json({ success: true, data: attachTags(rows) });
});

router.get('/', (req, res) => {
  const where = ['n.deleted_at IS NULL'];
  const params = {};

  if (req.query.folder) {
    params.folder = Number(req.query.folder);
    where.push('n.folder_id = @folder');
  }
  if (req.query.tag) {
    params.tag = String(req.query.tag).trim();
    where.push(`
      EXISTS (
        SELECT 1
        FROM note_tags nt
        WHERE nt.note_id = n.id
          AND nt.tag = @tag
      )
    `);
  }
  if (req.query.search) {
    params.search = `%${String(req.query.search).trim()}%`;
    where.push('(n.title LIKE @search OR n.content LIKE @search)');
  }
  if (req.query.pinned === '1' || req.query.pinned === 'true') {
    where.push('n.pinned = 1');
  }

  const rows = db
    .prepare(`
      SELECT n.*, f.name AS folder_name, p.name AS project_name
      FROM notes n
      LEFT JOIN note_folders f ON f.id = n.folder_id
      LEFT JOIN projects p ON p.id = n.project_id
      WHERE ${where.join(' AND ')}
      ORDER BY n.pinned DESC, n.updated_at DESC, n.id DESC
    `)
    .all(params);

  return res.json({ success: true, data: attachTags(rows) });
});

router.post('/', (req, res) => {
  const payload = payloadFromBody(req.body);
  const error = validatePayload(payload);
  if (error) return fail(res, error);

  const info = db
    .prepare(`
      INSERT INTO notes (title, content, folder_id, project_id, pinned, updated_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `)
    .run(payload.title, payload.content, payload.folder_id, payload.project_id, payload.pinned, nowSql());

  return res.status(201).json({ success: true, data: hydrateNote(getNoteRow(info.lastInsertRowid)) });
});

router.post('/tags/:id', (req, res) => {
  const note = getNoteRow(req.params.id);
  if (!note) return fail(res, 'Note not found', 404);
  const tag = String(req.body.tag || '').trim();
  if (!tag) return fail(res, 'tag is required');
  const existing = db
    .prepare('SELECT * FROM note_tags WHERE note_id = ? AND lower(tag) = lower(?)')
    .get(req.params.id, tag);
  if (existing) return res.json({ success: true, data: existing });
  const info = db.prepare('INSERT INTO note_tags (note_id, tag) VALUES (?, ?)').run(req.params.id, tag);
  db.prepare('UPDATE notes SET updated_at = ? WHERE id = ?').run(nowSql(), req.params.id);
  return res.status(201).json({
    success: true,
    data: db.prepare('SELECT * FROM note_tags WHERE id = ?').get(info.lastInsertRowid)
  });
});

router.delete('/tags/:tagId', (req, res) => {
  const existing = db.prepare('SELECT * FROM note_tags WHERE id = ?').get(req.params.tagId);
  if (!existing) return fail(res, 'Note tag not found', 404);
  db.transaction(() => {
    db.prepare('DELETE FROM note_tags WHERE id = ?').run(req.params.tagId);
    db.prepare('UPDATE notes SET updated_at = ? WHERE id = ?').run(nowSql(), existing.note_id);
  })();
  return res.json({ success: true, data: { id: Number(req.params.tagId), note_id: existing.note_id } });
});

router.get('/:id', (req, res) => {
  const note = hydrateNote(getNoteRow(req.params.id));
  if (!note) return fail(res, 'Note not found', 404);
  return res.json({ success: true, data: note });
});

router.put('/:id', (req, res) => {
  const existing = getNoteRow(req.params.id);
  if (!existing) return fail(res, 'Note not found', 404);

  const payload = payloadFromBody(req.body, existing);
  const error = validatePayload(payload);
  if (error) return fail(res, error);
  const updatedAt = nowSql();

  db.prepare(`
    UPDATE notes
    SET title = ?,
        content = ?,
        folder_id = ?,
        project_id = ?,
        pinned = ?,
        updated_at = ?
    WHERE id = ?
  `).run(
    payload.title,
    payload.content,
    payload.folder_id,
    payload.project_id,
    payload.pinned,
    updatedAt,
    req.params.id
  );

  return res.json({ success: true, data: hydrateNote(getNoteRow(req.params.id)) });
});

router.delete('/:id', (req, res) => {
  const existing = getNoteRow(req.params.id);
  if (!existing) return fail(res, 'Note not found', 404);
  const deletedAt = nowSql();
  db.prepare('UPDATE notes SET deleted_at = ?, updated_at = ? WHERE id = ?').run(
    deletedAt,
    deletedAt,
    req.params.id
  );
  return res.json({ success: true, data: { id: Number(req.params.id), deleted_at: deletedAt } });
});

module.exports = router;
