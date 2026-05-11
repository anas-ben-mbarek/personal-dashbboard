const express = require('express');
const db = require('../db');
const { calculateBalance } = require('../lib/balance');
const { monthBounds } = require('../lib/formatters');

const router = express.Router();

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function addDays(date, amount) {
  const next = new Date(`${date}T00:00:00.000Z`);
  next.setUTCDate(next.getUTCDate() + amount);
  return next.toISOString().slice(0, 10);
}

function addMonths(date, dayOfMonth) {
  const [year, month, day] = date.split('-').map(Number);
  const nextMonth = new Date(Date.UTC(year, month, 1));
  const daysInMonth = new Date(Date.UTC(nextMonth.getUTCFullYear(), nextMonth.getUTCMonth() + 1, 0)).getUTCDate();
  const targetDay = Math.min(Number(dayOfMonth || day || 1), daysInMonth);
  nextMonth.setUTCDate(targetDay);
  return nextMonth.toISOString().slice(0, 10);
}

function getWeekBounds(date = todayIso()) {
  const d = new Date(`${date}T00:00:00.000Z`);
  const day = d.getUTCDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setUTCDate(d.getUTCDate() + diff);
  const weekStart = d.toISOString().slice(0, 10);
  return { weekStart, weekEnd: addDays(weekStart, 6) };
}

function setting(key, fallback = '') {
  return db.prepare('SELECT value FROM app_settings WHERE key = ?').get(key)?.value ?? fallback;
}

function setSetting(key, value) {
  db.prepare(`
    INSERT INTO app_settings (key, value)
    VALUES (?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value
  `).run(key, value);
}

function spawnRecurringTodos(today) {
  const lastActiveDate = setting('last_active_date', today);
  if (lastActiveDate >= today) return 0;

  const templates = db
    .prepare(`
      SELECT *
      FROM recurring_todos
      WHERE is_active = 1 AND deleted_at IS NULL
      ORDER BY created_at ASC, id ASC
    `)
    .all();
  const insert = db.prepare(`
    INSERT INTO todos
      (title, priority, category, time_estimate, date, is_recurring, recurring_id)
    VALUES (?, ?, ?, ?, ?, 1, ?)
  `);
  let spawned = 0;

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
      insert.run(template.title, template.priority, template.category, template.time_estimate, today, template.id);
      spawned += 1;
    }
  });
  setSetting('last_active_date', today);
  return spawned;
}

function processRecurringTransactions(today) {
  const due = db
    .prepare(`
      SELECT *
      FROM recurring_transactions
      WHERE is_active = 1 AND next_occurrence <= ?
      ORDER BY next_occurrence ASC, id ASC
    `)
    .all(today);
  const insert = db.prepare(`
    INSERT INTO transactions
      (amount, type, category_id, account_id, to_account_id, date, description, is_recurring, recurring_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)
  `);
  const update = db.prepare('UPDATE recurring_transactions SET next_occurrence = ? WHERE id = ?');
  let created = 0;

  due.forEach((template) => {
    let nextOccurrence = template.next_occurrence;
    let guard = 0;
    while (nextOccurrence <= today && guard < 24) {
      guard += 1;
      let body = {};
      try {
        body = JSON.parse(template.template || '{}');
      } catch (error) {
        body = {};
      }

      const type = ['earning', 'spending', 'transfer'].includes(body.type) ? body.type : null;
      const amount = Number(body.amount);
      const accountId = Number(body.account_id);
      const toAccountId = type === 'transfer' ? Number(body.to_account_id) : null;
      const categoryId = type === 'transfer' ? null : Number(body.category_id);
      const exists = db
        .prepare('SELECT id FROM transactions WHERE recurring_id = ? AND date = ? AND deleted_at IS NULL')
        .get(template.id, nextOccurrence);

      if (type && Number.isFinite(amount) && amount > 0 && Number.isInteger(accountId) && !exists) {
        insert.run(
          amount,
          type,
          Number.isInteger(categoryId) && categoryId > 0 ? categoryId : null,
          accountId,
          Number.isInteger(toAccountId) && toAccountId > 0 ? toAccountId : null,
          nextOccurrence,
          body.description || template.template,
          template.id
        );
        created += 1;
      }
      nextOccurrence = addMonths(nextOccurrence, template.day_of_month);
    }
    update.run(nextOccurrence, template.id);
  });
  return created;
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

function pomodoroStreak(today) {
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

function taskStreak(today) {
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
    startMonth: `${year}-${String(startNumber).padStart(2, '0')}`,
    endMonth: `${year}-${String(endNumber).padStart(2, '0')}`
  };
}

function goalStats() {
  const quarter = currentQuarterInfo();
  const activeCount = db
    .prepare("SELECT COUNT(*) AS count FROM goals WHERE status = 'Active'")
    .get().count;
  const milestones = db
    .prepare(`
      SELECT gm.*, g.title AS goal_title, g.category AS goal_category
      FROM goal_milestones gm
      JOIN goals g ON g.id = gm.goal_id
      WHERE gm.deleted_at IS NULL
        AND gm.month BETWEEN @startMonth AND @endMonth
        AND g.status != 'Dropped'
      ORDER BY gm.month ASC, gm.created_at ASC
    `)
    .all({ startMonth: quarter.startMonth, endMonth: quarter.endMonth });
  const achievedThisYear = db
    .prepare(`
      SELECT COUNT(*) AS count
      FROM goals
      WHERE status = 'Achieved'
        AND achieved_at >= @start
        AND achieved_at < @end
    `)
    .get({ start: `${quarter.year}-01-01`, end: `${quarter.year + 1}-01-01` }).count;
  return {
    activeCount: activeCount || 0,
    achievedThisYear: achievedThisYear || 0,
    currentQuarterMilestones: milestones,
    quarter,
    quarterDone: milestones.filter((milestone) => milestone.status === 'done').length,
    quarterTotal: milestones.length
  };
}

function dashboardData() {
  const today = todayIso();
  const thisMonth = today.slice(0, 7);
  const { start, endExclusive } = monthBounds(thisMonth);
  const accounts = db
    .prepare('SELECT * FROM bank_accounts WHERE archived_at IS NULL ORDER BY created_at DESC, id DESC')
    .all()
    .map((account) => ({ ...account, balance: calculateBalance(account.id, db) }));

  const monthSummary = db
    .prepare(`
      SELECT
        COALESCE(SUM(CASE WHEN type = 'earning' THEN amount ELSE 0 END), 0) AS earned,
        COALESCE(SUM(CASE WHEN type = 'spending' THEN amount ELSE 0 END), 0) AS spent
      FROM transactions
      WHERE deleted_at IS NULL AND date >= ? AND date < ?
    `)
    .get(start, endExclusive);
  monthSummary.net = monthSummary.earned - monthSummary.spent;

  const todayTasks = db
    .prepare(`
      SELECT t.*, p.name AS project_name
      FROM todos t
      LEFT JOIN projects p ON p.id = t.project_id
      WHERE t.deleted_at IS NULL AND t.date = ?
      ORDER BY t.priority = 'Urgent' DESC, t.completed ASC, t.created_at ASC, t.id ASC
    `)
    .all(today);

  const pomodoroToday = db
    .prepare(`
      SELECT COUNT(*) AS sessions, COALESCE(SUM(duration), 0) AS minutes
      FROM pomodoro_sessions
      WHERE completed = 1
        AND deleted_at IS NULL
        AND type = 'focus'
        AND date(started_at) = ?
    `)
    .get(today);
  const pomodoroWeek = Array.from({ length: 7 }, (_, index) => {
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
  const pomodoroStats = {
    today: { sessions: pomodoroToday.sessions || 0, minutes: pomodoroToday.minutes || 0 },
    thisWeek: pomodoroWeek,
    streak: pomodoroStreak(today)
  };
  const pomodoroSettings = db.prepare('SELECT * FROM pomodoro_settings WHERE id = 1').get();

  const activeProjects = db
    .prepare(`
      SELECT *
      FROM projects
      WHERE archived_at IS NULL
        AND status IN ('In Progress','Blocked')
      ORDER BY status = 'Blocked' DESC, deadline IS NULL ASC, deadline ASC, created_at DESC
      LIMIT 5
    `)
    .all();

  const currentLearning = db
    .prepare(`
      SELECT l.*,
             COUNT(s.id) AS sessions_today,
             COALESCE(SUM(s.duration), 0) AS minutes_today
      FROM learning_topics l
      LEFT JOIN pomodoro_sessions s
        ON s.topic_id = l.id
       AND s.completed = 1
       AND s.deleted_at IS NULL
       AND s.type = 'focus'
       AND date(s.started_at) = @today
      WHERE l.deleted_at IS NULL AND l.status = 'In Progress'
      GROUP BY l.id
      ORDER BY l.progress DESC, l.created_at DESC
      LIMIT 3
    `)
    .all({ today });

  const week = getWeekBounds(today);
  const lastWeekStart = addDays(week.weekStart, -7);
  const lastWeekEnd = addDays(week.weekEnd, -7);
  const thisWeekSpent = db
    .prepare(`
      SELECT COALESCE(SUM(amount), 0) AS amount
      FROM transactions
      WHERE deleted_at IS NULL
        AND type = 'spending'
        AND date BETWEEN ? AND ?
    `)
    .get(week.weekStart, week.weekEnd).amount;
  const lastWeekSpent = db
    .prepare(`
      SELECT COALESCE(SUM(amount), 0) AS amount
      FROM transactions
      WHERE deleted_at IS NULL
        AND type = 'spending'
        AND date BETWEEN ? AND ?
    `)
    .get(lastWeekStart, lastWeekEnd).amount;
  const weeklySpend = {
    thisWeek: thisWeekSpent || 0,
    lastWeek: lastWeekSpent || 0,
    changePercent: lastWeekSpent ? Math.round(((thisWeekSpent - lastWeekSpent) / lastWeekSpent) * 100) : 0
  };

  const taskStats = {
    thisWeek: Array.from({ length: 7 }, (_, index) => {
      const date = addDays(today, index - 6);
      const row = dayCompletion(date);
      const rate = row.total ? Math.round(((row.completed || 0) / row.total) * 100) : 0;
      return { date, completed: row.completed || 0, total: row.total || 0, rate, amount: rate };
    }),
    streak: taskStreak(today)
  };

  const modulePulse = {
    savingsGoals: db
      .prepare("SELECT COUNT(*) AS count FROM savings_goals WHERE deleted_at IS NULL AND status = 'active'")
      .get().count,
    notes: db.prepare('SELECT COUNT(*) AS count FROM notes WHERE deleted_at IS NULL').get().count,
    ideas: db.prepare('SELECT COUNT(*) AS count FROM ideas WHERE archived_at IS NULL').get().count,
    skills: db.prepare('SELECT COUNT(*) AS count FROM skills').get().count
  };

  return {
    today,
    accounts,
    monthSummary,
    todayTasks,
    pomodoroStats,
    pomodoroSettings,
    activeProjects,
    currentLearning,
    goalStats: goalStats(),
    weeklySpend,
    taskStats,
    modulePulse,
    focusStatement: setting('focus_statement', '')
  };
}

router.post('/materialize', (req, res) => {
  const today = todayIso();
  const result = db.transaction(() => ({
    recurringTodos: spawnRecurringTodos(today),
    recurringTransactions: processRecurringTransactions(today)
  }))();
  res.json({ success: true, data: { date: today, ...result } });
});

router.get('/', (req, res) => {
  res.json({ success: true, data: dashboardData() });
});

module.exports = router;
