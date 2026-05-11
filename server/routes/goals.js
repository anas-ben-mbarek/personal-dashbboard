const express = require('express');
const db = require('../db');
const { fail } = require('../middleware/validate');
const { nowSql } = require('../lib/formatters');

const router = express.Router();

const CATEGORIES = ['Career', 'Financial', 'Learning', 'Health', 'Personal', 'Business'];
const STATUSES = ['Active', 'Achieved', 'Dropped'];

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function currentMonth() {
  return todayIso().slice(0, 7);
}

function isDate(value) {
  return !value || /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function isMonth(value) {
  return !value || /^\d{4}-\d{2}$/.test(value);
}

function nullableText(value) {
  if (value === undefined || value === null) return null;
  const text = String(value).trim();
  return text || null;
}

function boundedProgress(value, fallback = 0) {
  if (value === undefined || value === null || value === '') return fallback;
  const number = Number(value);
  return Number.isInteger(number) && number >= 0 && number <= 100 ? number : null;
}

function cleanIds(values) {
  if (!Array.isArray(values)) return [];
  return [...new Set(values.map((value) => Number(value)).filter((id) => Number.isInteger(id) && id > 0))];
}

function monthAt(year, number) {
  return `${year}-${String(number).padStart(2, '0')}`;
}

function currentQuarterInfo(date = new Date()) {
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth() + 1;
  const quarter = Math.floor((month - 1) / 3) + 1;
  const startNumber = (quarter - 1) * 3 + 1;
  const endNumber = startNumber + 2;
  return {
    year,
    quarter,
    label: `Q${quarter} ${year}`,
    startMonth: monthAt(year, startNumber),
    endMonth: monthAt(year, endNumber)
  };
}

function getGoal(id) {
  return db.prepare('SELECT * FROM goals WHERE id = ?').get(id);
}

function activeMilestones(goalId) {
  return db
    .prepare(`
      SELECT *
      FROM goal_milestones
      WHERE goal_id = ? AND deleted_at IS NULL
      ORDER BY month IS NULL, month ASC, status ASC, created_at ASC, id ASC
    `)
    .all(goalId);
}

function checkins(goalId) {
  return db
    .prepare(`
      SELECT *
      FROM goal_checkins
      WHERE goal_id = ?
      ORDER BY month DESC, created_at DESC, id DESC
    `)
    .all(goalId);
}

function linkedProjects(goalId) {
  return db
    .prepare(`
      SELECT p.id, p.name, p.status
      FROM goal_projects gp
      JOIN projects p ON p.id = gp.project_id
      WHERE gp.goal_id = ?
        AND gp.deleted_at IS NULL
        AND p.archived_at IS NULL
      ORDER BY p.name COLLATE NOCASE ASC
    `)
    .all(goalId);
}

function linkedLearning(goalId) {
  return db
    .prepare(`
      SELECT l.id, l.name, l.status, l.progress
      FROM goal_learning gl
      JOIN learning_topics l ON l.id = gl.topic_id
      WHERE gl.goal_id = ?
        AND gl.deleted_at IS NULL
        AND l.deleted_at IS NULL
      ORDER BY l.name COLLATE NOCASE ASC
    `)
    .all(goalId);
}

function hydrateGoal(goal) {
  if (!goal) return null;
  const milestones = activeMilestones(goal.id);
  return {
    ...goal,
    milestones,
    checkins: checkins(goal.id),
    projects: linkedProjects(goal.id),
    learning: linkedLearning(goal.id),
    milestone_count: milestones.length,
    done_milestone_count: milestones.filter((milestone) => milestone.status === 'done').length
  };
}

function recalculateProgress(goalId) {
  const row = db
    .prepare(`
      SELECT COUNT(*) AS total,
             SUM(CASE WHEN status = 'done' THEN 1 ELSE 0 END) AS done
      FROM goal_milestones
      WHERE goal_id = ? AND deleted_at IS NULL
    `)
    .get(goalId);

  if (!row.total) return null;
  const progress = Math.round(((row.done || 0) / row.total) * 100);
  db.prepare('UPDATE goals SET progress = ? WHERE id = ?').run(progress, goalId);
  return progress;
}

function goalPayload(body, existing = {}) {
  const status = body.status !== undefined ? body.status : existing.status || 'Active';
  const progress =
    body.progress !== undefined ? boundedProgress(body.progress) : boundedProgress(existing.progress, 0);

  return {
    title: body.title !== undefined ? String(body.title).trim() : existing.title,
    description:
      body.description !== undefined ? nullableText(body.description) : existing.description || null,
    why: body.why !== undefined ? nullableText(body.why) : existing.why || null,
    category: body.category !== undefined ? body.category : existing.category || 'Personal',
    target_date:
      body.target_date !== undefined ? nullableText(body.target_date) : existing.target_date || null,
    status,
    progress
  };
}

function validateGoal(payload) {
  if (!payload.title) return 'title is required';
  if (!CATEGORIES.includes(payload.category)) return `category must be one of: ${CATEGORIES.join(', ')}`;
  if (!STATUSES.includes(payload.status)) return `status must be one of: ${STATUSES.join(', ')}`;
  if (payload.progress === null) return 'progress must be an integer between 0 and 100';
  if (!isDate(payload.target_date)) return 'target_date must be YYYY-MM-DD';
  return null;
}

function validateMilestone(body) {
  const title = String(body.title || '').trim();
  const month = nullableText(body.month);
  const status = body.status || 'pending';
  if (!title) return { error: 'milestone title is required' };
  if (!isMonth(month)) return { error: 'milestone month must be YYYY-MM' };
  if (!['pending', 'done'].includes(status)) return { error: 'milestone status must be pending or done' };
  return { title, month, status };
}

function linkProject(goalId, projectId) {
  const project = db
    .prepare('SELECT id FROM projects WHERE id = ? AND archived_at IS NULL')
    .get(projectId);
  if (!project) return 'project_id is invalid';
  db.prepare(`
    INSERT INTO goal_projects (goal_id, project_id, deleted_at)
    VALUES (?, ?, NULL)
    ON CONFLICT(goal_id, project_id) DO UPDATE SET deleted_at = NULL
  `).run(goalId, projectId);
  return null;
}

function linkLearning(goalId, topicId) {
  const topic = db
    .prepare('SELECT id FROM learning_topics WHERE id = ? AND deleted_at IS NULL')
    .get(topicId);
  if (!topic) return 'topic_id is invalid';
  db.prepare(`
    INSERT INTO goal_learning (goal_id, topic_id, deleted_at)
    VALUES (?, ?, NULL)
    ON CONFLICT(goal_id, topic_id) DO UPDATE SET deleted_at = NULL
  `).run(goalId, topicId);
  return null;
}

function updateGoalRow(id, payload, existing) {
  let achievedAt = existing.achieved_at || null;
  let progress = payload.progress;

  if (payload.status === 'Achieved') {
    achievedAt = existing.status === 'Achieved' && existing.achieved_at ? existing.achieved_at : todayIso();
    progress = 100;
  } else if (payload.status === 'Active') {
    achievedAt = null;
  } else if (payload.status === 'Dropped') {
    achievedAt = null;
  }

  db.prepare(`
    UPDATE goals
    SET title = ?,
        description = ?,
        why = ?,
        category = ?,
        target_date = ?,
        status = ?,
        progress = ?,
        achieved_at = ?
    WHERE id = ?
  `).run(
    payload.title,
    payload.description,
    payload.why,
    payload.category,
    payload.target_date,
    payload.status,
    progress,
    achievedAt,
    id
  );
}

function statsPayload() {
  const quarter = currentQuarterInfo();
  const activeCount = db
    .prepare("SELECT COUNT(*) AS count FROM goals WHERE status = 'Active'")
    .get().count;

  const achievedGoalsThisYear = db
    .prepare(`
      SELECT *
      FROM goals
      WHERE status = 'Achieved'
        AND achieved_at >= @start
        AND achieved_at < @end
      ORDER BY achieved_at DESC, id DESC
    `)
    .all({ start: `${quarter.year}-01-01`, end: `${quarter.year + 1}-01-01` });

  const currentQuarterMilestones = db
    .prepare(`
      SELECT gm.*, g.title AS goal_title, g.category AS goal_category
      FROM goal_milestones gm
      JOIN goals g ON g.id = gm.goal_id
      WHERE gm.deleted_at IS NULL
        AND gm.month BETWEEN @startMonth AND @endMonth
        AND g.status != 'Dropped'
      ORDER BY gm.month ASC, gm.status ASC, gm.created_at ASC
    `)
    .all({ startMonth: quarter.startMonth, endMonth: quarter.endMonth });

  const byCategory = db
    .prepare(`
      SELECT category AS name, COUNT(*) AS amount
      FROM goals
      WHERE status != 'Dropped'
      GROUP BY category
      ORDER BY amount DESC, category ASC
    `)
    .all();

  const activeGoals = db
    .prepare(`
      SELECT *
      FROM goals
      WHERE status = 'Active'
      ORDER BY target_date IS NULL, target_date ASC, created_at DESC
      LIMIT 6
    `)
    .all()
    .map(hydrateGoal);

  return {
    activeCount: activeCount || 0,
    achievedThisYear: achievedGoalsThisYear.length,
    achievedGoalsThisYear,
    currentQuarterMilestones,
    byCategory,
    quarter,
    activeGoals
  };
}

router.get('/stats', (req, res) => {
  res.json({ success: true, data: statsPayload() });
});

router.get('/', (req, res) => {
  const where = [];
  const params = {};
  if (req.query.status) {
    const statuses = String(req.query.status)
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
    if (statuses.length) {
      const placeholders = statuses.map((_, index) => `@status${index}`).join(',');
      statuses.forEach((status, index) => {
        params[`status${index}`] = status;
      });
      where.push(`status IN (${placeholders})`);
    }
  }
  if (req.query.category) {
    params.category = req.query.category;
    where.push('category = @category');
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const rows = db
    .prepare(`
      SELECT *
      FROM goals
      ${whereSql}
      ORDER BY
        CASE status WHEN 'Active' THEN 1 WHEN 'Achieved' THEN 2 ELSE 3 END,
        target_date IS NULL ASC,
        target_date ASC,
        created_at DESC
    `)
    .all(params)
    .map(hydrateGoal);
  res.json({ success: true, data: rows });
});

router.post('/', (req, res) => {
  const payload = goalPayload(req.body);
  const error = validateGoal(payload);
  if (error) return fail(res, error);

  const milestones = Array.isArray(req.body.milestones)
    ? req.body.milestones.map(validateMilestone).filter((milestone) => milestone.title || milestone.error)
    : [];
  const milestoneError = milestones.find((milestone) => milestone.error);
  if (milestoneError) return fail(res, milestoneError.error);

  const projectIds = cleanIds(req.body.project_ids);
  const topicIds = cleanIds(req.body.learning_topic_ids || req.body.topic_ids);
  const invalidProject = projectIds.find(
    (projectId) =>
      !db.prepare('SELECT id FROM projects WHERE id = ? AND archived_at IS NULL').get(projectId)
  );
  if (invalidProject) return fail(res, 'project_id is invalid');
  const invalidTopic = topicIds.find(
    (topicId) =>
      !db.prepare('SELECT id FROM learning_topics WHERE id = ? AND deleted_at IS NULL').get(topicId)
  );
  if (invalidTopic) return fail(res, 'topic_id is invalid');

  const goal = db.transaction(() => {
    const info = db
      .prepare(`
        INSERT INTO goals (title, description, why, category, target_date, status, progress, achieved_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        payload.title,
        payload.description,
        payload.why,
        payload.category,
        payload.target_date,
        payload.status,
        payload.status === 'Achieved' ? 100 : payload.progress,
        payload.status === 'Achieved' ? todayIso() : null
      );

    const goalId = info.lastInsertRowid;
    const insertMilestone = db.prepare(`
      INSERT INTO goal_milestones (goal_id, title, month, status)
      VALUES (?, ?, ?, ?)
    `);
    milestones.forEach((milestone) => {
      insertMilestone.run(goalId, milestone.title, milestone.month, milestone.status);
    });

    projectIds.forEach((projectId) => {
      const linkError = linkProject(goalId, projectId);
      if (linkError) throw new Error(linkError);
    });
    topicIds.forEach((topicId) => {
      const linkError = linkLearning(goalId, topicId);
      if (linkError) throw new Error(linkError);
    });

    if (payload.status !== 'Achieved') recalculateProgress(goalId);
    return hydrateGoal(getGoal(goalId));
  })();

  res.status(201).json({ success: true, data: goal });
});

router.get('/:id/checkins', (req, res) => {
  const goal = getGoal(req.params.id);
  if (!goal) return fail(res, 'Goal not found', 404);
  res.json({ success: true, data: checkins(req.params.id) });
});

router.post('/:id/checkins', (req, res) => {
  const goal = getGoal(req.params.id);
  if (!goal) return fail(res, 'Goal not found', 404);
  const month = req.body.month || currentMonth();
  if (!isMonth(month)) return fail(res, 'month must be YYYY-MM');
  const note = String(req.body.note || '').trim();
  if (!note) return fail(res, 'note is required');

  const info = db
    .prepare('INSERT INTO goal_checkins (goal_id, month, note) VALUES (?, ?, ?)')
    .run(req.params.id, month, note);
  const checkin = db.prepare('SELECT * FROM goal_checkins WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json({ success: true, data: { checkin, goal: hydrateGoal(getGoal(req.params.id)) } });
});

router.post('/:id/milestones', (req, res) => {
  const goal = getGoal(req.params.id);
  if (!goal) return fail(res, 'Goal not found', 404);
  const payload = validateMilestone(req.body);
  if (payload.error) return fail(res, payload.error);

  const info = db
    .prepare('INSERT INTO goal_milestones (goal_id, title, month, status) VALUES (?, ?, ?, ?)')
    .run(req.params.id, payload.title, payload.month, payload.status);
  recalculateProgress(req.params.id);
  const milestone = db.prepare('SELECT * FROM goal_milestones WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json({ success: true, data: { milestone, goal: hydrateGoal(getGoal(req.params.id)) } });
});

router.put('/milestones/:id', (req, res) => {
  const existing = db
    .prepare('SELECT * FROM goal_milestones WHERE id = ? AND deleted_at IS NULL')
    .get(req.params.id);
  if (!existing) return fail(res, 'Milestone not found', 404);

  const title = req.body.title !== undefined ? String(req.body.title).trim() : existing.title;
  const month = req.body.month !== undefined ? nullableText(req.body.month) : existing.month;
  const status = req.body.status !== undefined ? req.body.status : existing.status;
  if (!title) return fail(res, 'milestone title is required');
  if (!isMonth(month)) return fail(res, 'milestone month must be YYYY-MM');
  if (!['pending', 'done'].includes(status)) return fail(res, 'milestone status must be pending or done');

  db.prepare('UPDATE goal_milestones SET title = ?, month = ?, status = ? WHERE id = ?').run(
    title,
    month,
    status,
    req.params.id
  );
  recalculateProgress(existing.goal_id);
  const milestone = db.prepare('SELECT * FROM goal_milestones WHERE id = ?').get(req.params.id);
  res.json({ success: true, data: { milestone, goal: hydrateGoal(getGoal(existing.goal_id)) } });
});

router.delete('/milestones/:id', (req, res) => {
  const existing = db
    .prepare('SELECT * FROM goal_milestones WHERE id = ? AND deleted_at IS NULL')
    .get(req.params.id);
  if (!existing) return fail(res, 'Milestone not found', 404);
  db.prepare('UPDATE goal_milestones SET deleted_at = ? WHERE id = ?').run(nowSql(), req.params.id);
  recalculateProgress(existing.goal_id);
  res.json({ success: true, data: { id: Number(req.params.id), goal: hydrateGoal(getGoal(existing.goal_id)) } });
});

router.post('/:id/projects/:projectId', (req, res) => {
  const goal = getGoal(req.params.id);
  if (!goal) return fail(res, 'Goal not found', 404);
  const error = linkProject(req.params.id, Number(req.params.projectId));
  if (error) return fail(res, error);
  res.status(201).json({ success: true, data: hydrateGoal(getGoal(req.params.id)) });
});

router.delete('/:id/projects/:projectId', (req, res) => {
  const goal = getGoal(req.params.id);
  if (!goal) return fail(res, 'Goal not found', 404);
  db.prepare('UPDATE goal_projects SET deleted_at = ? WHERE goal_id = ? AND project_id = ?').run(
    nowSql(),
    req.params.id,
    req.params.projectId
  );
  res.json({ success: true, data: hydrateGoal(getGoal(req.params.id)) });
});

router.post('/:id/learning/:topicId', (req, res) => {
  const goal = getGoal(req.params.id);
  if (!goal) return fail(res, 'Goal not found', 404);
  const error = linkLearning(req.params.id, Number(req.params.topicId));
  if (error) return fail(res, error);
  res.status(201).json({ success: true, data: hydrateGoal(getGoal(req.params.id)) });
});

router.delete('/:id/learning/:topicId', (req, res) => {
  const goal = getGoal(req.params.id);
  if (!goal) return fail(res, 'Goal not found', 404);
  db.prepare('UPDATE goal_learning SET deleted_at = ? WHERE goal_id = ? AND topic_id = ?').run(
    nowSql(),
    req.params.id,
    req.params.topicId
  );
  res.json({ success: true, data: hydrateGoal(getGoal(req.params.id)) });
});

router.get('/:id', (req, res) => {
  const goal = hydrateGoal(getGoal(req.params.id));
  if (!goal) return fail(res, 'Goal not found', 404);
  res.json({ success: true, data: goal });
});

router.put('/:id', (req, res) => {
  const existing = getGoal(req.params.id);
  if (!existing) return fail(res, 'Goal not found', 404);

  const payload = goalPayload(req.body, existing);
  const error = validateGoal(payload);
  if (error) return fail(res, error);

  updateGoalRow(req.params.id, payload, existing);
  if (payload.status !== 'Achieved') recalculateProgress(req.params.id);
  res.json({ success: true, data: hydrateGoal(getGoal(req.params.id)) });
});

router.delete('/:id', (req, res) => {
  const existing = getGoal(req.params.id);
  if (!existing) return fail(res, 'Goal not found', 404);
  db.prepare("UPDATE goals SET status = 'Dropped', achieved_at = NULL WHERE id = ?").run(req.params.id);
  res.json({ success: true, data: hydrateGoal(getGoal(req.params.id)) });
});

module.exports = router;
