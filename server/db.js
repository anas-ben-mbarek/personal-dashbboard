const path = require('path');
require('dotenv').config();

const dbPath = path.resolve(process.cwd(), process.env.DB_PATH || './data/crm.db');

function createDatabase(filename) {
  try {
    const Database = require('better-sqlite3');
    return new Database(filename);
  } catch (error) {
    const { DatabaseSync } = require('node:sqlite');
    const database = new DatabaseSync(filename);
    database.pragma = (statement) => database.exec(`PRAGMA ${statement}`);
    database.transaction = (fn) => {
      return (...args) => {
        database.exec('BEGIN');
        try {
          const result = fn(...args);
          database.exec('COMMIT');
          return result;
        } catch (transactionError) {
          database.exec('ROLLBACK');
          throw transactionError;
        }
      };
    };
    return database;
  }
}

const db = createDatabase(dbPath);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS bank_accounts (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  name            TEXT NOT NULL,
  type            TEXT NOT NULL CHECK(type IN ('Checking','Savings','Cash','Crypto','Other')),
  initial_balance REAL NOT NULL DEFAULT 0,
  color           TEXT,
  created_at      TEXT NOT NULL DEFAULT (datetime('now')),
  archived_at     TEXT
);

CREATE TABLE IF NOT EXISTS transaction_categories (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       TEXT NOT NULL UNIQUE,
  type       TEXT NOT NULL CHECK(type IN ('earning','spending','both')),
  is_default INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS transactions (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  amount        REAL NOT NULL CHECK(amount > 0),
  type          TEXT NOT NULL CHECK(type IN ('earning','spending','transfer')),
  category_id   INTEGER REFERENCES transaction_categories(id),
  account_id    INTEGER NOT NULL REFERENCES bank_accounts(id),
  to_account_id INTEGER REFERENCES bank_accounts(id),
  date          TEXT NOT NULL,
  description   TEXT,
  is_recurring  INTEGER NOT NULL DEFAULT 0,
  recurring_id  INTEGER,
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),
  deleted_at    TEXT
);

CREATE TABLE IF NOT EXISTS recurring_transactions (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  template        TEXT NOT NULL,
  frequency       TEXT NOT NULL DEFAULT 'monthly',
  day_of_month    INTEGER,
  next_occurrence TEXT NOT NULL,
  is_active       INTEGER NOT NULL DEFAULT 1,
  created_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS budget_limits (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  category_id INTEGER NOT NULL REFERENCES transaction_categories(id),
  amount      REAL NOT NULL CHECK(amount > 0),
  period      TEXT NOT NULL DEFAULT 'monthly',
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS savings_goals (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  name           TEXT NOT NULL,
  target_amount  REAL NOT NULL CHECK(target_amount > 0),
  current_amount REAL NOT NULL DEFAULT 0,
  target_date    TEXT,
  status         TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','completed','archived')),
  created_at     TEXT NOT NULL DEFAULT (datetime('now')),
  completed_at   TEXT
);

CREATE TABLE IF NOT EXISTS savings_contributions (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  goal_id    INTEGER NOT NULL REFERENCES savings_goals(id),
  amount     REAL NOT NULL CHECK(amount > 0),
  note       TEXT,
  date       TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS projects (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS clients (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT NOT NULL UNIQUE,
  company     TEXT,
  email       TEXT,
  phone       TEXT,
  website     TEXT,
  status      TEXT NOT NULL DEFAULT 'Active' CHECK(status IN ('Lead','Active','Paused','Archived')),
  notes       TEXT,
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT NOT NULL DEFAULT (datetime('now')),
  archived_at TEXT
);

CREATE TABLE IF NOT EXISTS learning_topics (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS learning_tags (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  topic_id INTEGER NOT NULL REFERENCES learning_topics(id),
  tag      TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS skills (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  name            TEXT NOT NULL,
  category        TEXT NOT NULL CHECK(category IN ('Frontend','Backend','DevOps','Design','Mobile','Soft Skills','Languages','Tools','Other')),
  level           TEXT NOT NULL CHECK(level IN ('Beginner','Intermediate','Advanced','Expert')),
  acquired_date   TEXT,
  last_used_date  TEXT,
  source_topic_id INTEGER REFERENCES learning_topics(id),
  created_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS skill_projects (
  skill_id   INTEGER NOT NULL REFERENCES skills(id),
  project_id INTEGER NOT NULL REFERENCES projects(id),
  PRIMARY KEY (skill_id, project_id)
);

CREATE TABLE IF NOT EXISTS note_folders (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS notes (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  title      TEXT NOT NULL,
  content    TEXT NOT NULL DEFAULT '',
  folder_id  INTEGER REFERENCES note_folders(id),
  project_id INTEGER REFERENCES projects(id),
  pinned     INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS note_tags (
  id      INTEGER PRIMARY KEY AUTOINCREMENT,
  note_id INTEGER NOT NULL REFERENCES notes(id),
  tag     TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ideas (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  title           TEXT NOT NULL,
  description     TEXT,
  problem_solved  TEXT,
  status          TEXT NOT NULL DEFAULT 'Raw Idea' CHECK(status IN ('Raw Idea','Researching','Validated','Rejected','Converted to Project')),
  category        TEXT NOT NULL DEFAULT 'App' CHECK(category IN ('App','Business','Content','Tool','Feature','Other')),
  excitement      INTEGER NOT NULL DEFAULT 3 CHECK(excitement BETWEEN 1 AND 5),
  reference_links TEXT,
  project_id      INTEGER REFERENCES projects(id),
  created_at      TEXT NOT NULL DEFAULT (datetime('now')),
  archived_at     TEXT
);

CREATE TABLE IF NOT EXISTS app_settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS weekly_reviews (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  week_start      TEXT NOT NULL UNIQUE,
  week_end        TEXT NOT NULL,
  accomplished    TEXT,
  blockers        TEXT,
  learned         TEXT,
  energy_notes    TEXT,
  next_week_focus TEXT,
  mood_rating     INTEGER CHECK(mood_rating BETWEEN 1 AND 5),
  created_at      TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS goals (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  title       TEXT NOT NULL,
  description TEXT,
  why         TEXT,
  category    TEXT NOT NULL
              CHECK(category IN ('Career','Financial','Learning','Health','Personal','Business')),
  target_date TEXT,
  status      TEXT NOT NULL DEFAULT 'Active'
              CHECK(status IN ('Active','Achieved','Dropped')),
  progress    INTEGER NOT NULL DEFAULT 0 CHECK(progress BETWEEN 0 AND 100),
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  achieved_at TEXT
);

CREATE TABLE IF NOT EXISTS goal_milestones (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  goal_id    INTEGER NOT NULL REFERENCES goals(id),
  title      TEXT NOT NULL,
  month      TEXT,
  status     TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','done')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS goal_checkins (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  goal_id    INTEGER NOT NULL REFERENCES goals(id),
  month      TEXT NOT NULL,
  note       TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS goal_projects (
  goal_id    INTEGER NOT NULL REFERENCES goals(id),
  project_id INTEGER NOT NULL REFERENCES projects(id),
  deleted_at TEXT,
  PRIMARY KEY (goal_id, project_id)
);

CREATE TABLE IF NOT EXISTS goal_learning (
  goal_id    INTEGER NOT NULL REFERENCES goals(id),
  topic_id   INTEGER NOT NULL REFERENCES learning_topics(id),
  deleted_at TEXT,
  PRIMARY KEY (goal_id, topic_id)
);

CREATE TABLE IF NOT EXISTS pomodoro_sessions (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  label      TEXT,
  duration   INTEGER NOT NULL,
  type       TEXT NOT NULL DEFAULT 'focus' CHECK(type IN ('focus','short_break','long_break')),
  project_id INTEGER REFERENCES projects(id),
  topic_id   INTEGER REFERENCES learning_topics(id),
  started_at TEXT NOT NULL,
  completed  INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS pomodoro_settings (
  id                         INTEGER PRIMARY KEY DEFAULT 1,
  focus_duration             INTEGER NOT NULL DEFAULT 25,
  short_break                INTEGER NOT NULL DEFAULT 5,
  long_break                 INTEGER NOT NULL DEFAULT 15,
  sessions_before_long_break INTEGER NOT NULL DEFAULT 4,
  sound_enabled              INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS recurring_todos (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  title         TEXT NOT NULL,
  priority      TEXT NOT NULL DEFAULT 'Normal' CHECK(priority IN ('Normal','Urgent')),
  category      TEXT NOT NULL DEFAULT 'Work' CHECK(category IN ('Work','Personal','Errands','Learning')),
  time_estimate INTEGER,
  is_active     INTEGER NOT NULL DEFAULT 1,
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),
  deleted_at    TEXT
);

CREATE TABLE IF NOT EXISTS todos (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  title         TEXT NOT NULL,
  priority      TEXT NOT NULL DEFAULT 'Normal' CHECK(priority IN ('Normal','Urgent')),
  category      TEXT NOT NULL DEFAULT 'Work' CHECK(category IN ('Work','Personal','Errands','Learning')),
  time_estimate INTEGER,
  project_id    INTEGER REFERENCES projects(id),
  date          TEXT NOT NULL,
  completed     INTEGER NOT NULL DEFAULT 0,
  completed_at  TEXT,
  carried_over  INTEGER NOT NULL DEFAULT 0,
  is_recurring  INTEGER NOT NULL DEFAULT 0,
  recurring_id  INTEGER REFERENCES recurring_todos(id),
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),
  deleted_at    TEXT
);

CREATE TABLE IF NOT EXISTS project_tags (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL REFERENCES projects(id),
  tag        TEXT NOT NULL,
  deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS project_milestones (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL REFERENCES projects(id),
  title      TEXT NOT NULL,
  status     TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','done')),
  due_date   TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS project_status_log (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id  INTEGER NOT NULL REFERENCES projects(id),
  from_status TEXT,
  to_status   TEXT NOT NULL,
  changed_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_transactions_account_date ON transactions(account_id, date, deleted_at);
CREATE INDEX IF NOT EXISTS idx_transactions_to_account_date ON transactions(to_account_id, date, deleted_at);
CREATE INDEX IF NOT EXISTS idx_transactions_category_date ON transactions(category_id, date, deleted_at);
CREATE INDEX IF NOT EXISTS idx_budget_limits_category ON budget_limits(category_id);
CREATE INDEX IF NOT EXISTS idx_savings_contributions_goal ON savings_contributions(goal_id, date);
CREATE INDEX IF NOT EXISTS idx_pomodoro_sessions_started ON pomodoro_sessions(started_at, completed);
CREATE INDEX IF NOT EXISTS idx_pomodoro_sessions_project ON pomodoro_sessions(project_id, started_at);
CREATE INDEX IF NOT EXISTS idx_clients_status ON clients(status, archived_at);
CREATE INDEX IF NOT EXISTS idx_todos_date ON todos(date, deleted_at, completed);
CREATE INDEX IF NOT EXISTS idx_todos_project ON todos(project_id, date);
CREATE INDEX IF NOT EXISTS idx_project_tags_project ON project_tags(project_id, deleted_at);
CREATE INDEX IF NOT EXISTS idx_project_milestones_project ON project_milestones(project_id, deleted_at);
CREATE INDEX IF NOT EXISTS idx_project_status_log_project ON project_status_log(project_id, changed_at);
CREATE INDEX IF NOT EXISTS idx_learning_tags_topic ON learning_tags(topic_id);
CREATE INDEX IF NOT EXISTS idx_skills_category_level ON skills(category, level);
CREATE INDEX IF NOT EXISTS idx_skill_projects_skill ON skill_projects(skill_id);
CREATE INDEX IF NOT EXISTS idx_skill_projects_project ON skill_projects(project_id);
CREATE INDEX IF NOT EXISTS idx_notes_folder ON notes(folder_id, deleted_at, updated_at);
CREATE INDEX IF NOT EXISTS idx_notes_project ON notes(project_id, deleted_at);
CREATE INDEX IF NOT EXISTS idx_note_tags_note ON note_tags(note_id);
CREATE INDEX IF NOT EXISTS idx_ideas_status_category ON ideas(status, category, archived_at);
CREATE INDEX IF NOT EXISTS idx_weekly_reviews_start ON weekly_reviews(week_start);
CREATE INDEX IF NOT EXISTS idx_goals_status_category ON goals(status, category);
CREATE INDEX IF NOT EXISTS idx_goal_milestones_goal ON goal_milestones(goal_id, deleted_at, month);
CREATE INDEX IF NOT EXISTS idx_goal_checkins_goal ON goal_checkins(goal_id, month);
CREATE INDEX IF NOT EXISTS idx_goal_projects_project ON goal_projects(project_id, deleted_at);
CREATE INDEX IF NOT EXISTS idx_goal_learning_topic ON goal_learning(topic_id, deleted_at);
`);

function addColumn(table, definition) {
  try {
    db.prepare(`ALTER TABLE ${table} ADD COLUMN ${definition}`).run();
  } catch (error) {
    if (!/duplicate column name/i.test(error.message)) throw error;
  }
}

[
  'description TEXT',
  "status TEXT NOT NULL DEFAULT 'Planning' CHECK(status IN ('Planning','In Progress','Blocked','On Hold','Done','Cancelled'))",
  "priority TEXT NOT NULL DEFAULT 'Medium' CHECK(priority IN ('Low','Medium','High','Critical'))",
  "category TEXT NOT NULL DEFAULT 'Personal' CHECK(category IN ('Freelance','Personal','Open Source','Learning Project'))",
  'client_id INTEGER REFERENCES clients(id)',
  'client_name TEXT',
  'revenue REAL',
  'start_date TEXT',
  'deadline TEXT',
  'repo_url TEXT',
  'live_url TEXT',
  'archived_at TEXT'
].forEach((definition) => addColumn('projects', definition));

[
  "source_type TEXT CHECK(source_type IN ('YouTube','Udemy','Book','Documentation','Mentor','Other'))",
  'source_url TEXT',
  "status TEXT NOT NULL DEFAULT 'Not Started' CHECK(status IN ('Not Started','In Progress','Completed','On Hold'))",
  'progress INTEGER NOT NULL DEFAULT 0',
  'start_date TEXT',
  'completed_date TEXT',
  'rating INTEGER',
  'notes TEXT',
  'deleted_at TEXT'
].forEach((definition) => addColumn('learning_topics', definition));

addColumn('project_tags', 'deleted_at TEXT');
addColumn('project_milestones', 'deleted_at TEXT');
addColumn('recurring_todos', 'deleted_at TEXT');
addColumn('pomodoro_sessions', 'deleted_at TEXT');
addColumn('savings_goals', 'deleted_at TEXT');
addColumn('ideas', 'notes TEXT');
addColumn('goal_milestones', 'deleted_at TEXT');
addColumn('goal_projects', 'deleted_at TEXT');
addColumn('goal_learning', 'deleted_at TEXT');

db.prepare(`
  INSERT OR IGNORE INTO clients (name, status, notes)
  SELECT DISTINCT trim(client_name), 'Active', 'Migrated from project client name'
  FROM projects
  WHERE client_name IS NOT NULL
    AND trim(client_name) <> ''
`).run();

db.prepare(`
  UPDATE projects
  SET client_id = (
    SELECT clients.id
    FROM clients
    WHERE clients.name = trim(projects.client_name)
      AND clients.archived_at IS NULL
    LIMIT 1
  )
  WHERE client_id IS NULL
    AND client_name IS NOT NULL
    AND trim(client_name) <> ''
`).run();

const seedCategories = db.prepare(`
  INSERT OR IGNORE INTO transaction_categories (name, type, is_default)
  VALUES (?, ?, 1)
`);

[
  ['Food & Groceries', 'spending'],
  ['Transport', 'spending'],
  ['Entertainment', 'spending'],
  ['Bills & Subscriptions', 'spending'],
  ['Education', 'spending'],
  ['Health', 'spending'],
  ['Shopping', 'spending'],
  ['Housing', 'spending'],
  ['Other', 'spending'],
  ['Salary', 'earning'],
  ['Freelance', 'earning'],
  ['Investment', 'earning'],
  ['Gift', 'earning'],
  ['Other earning', 'earning']
].forEach((row) => seedCategories.run(...row));

db.prepare(`
  INSERT OR IGNORE INTO app_settings (key, value)
  VALUES ('focus_statement', '')
`).run();

db.prepare(`
  INSERT OR IGNORE INTO app_settings (key, value)
  VALUES ('last_active_date', date('now'))
`).run();

db.prepare(`
  INSERT OR IGNORE INTO note_folders (name)
  VALUES ('Inbox')
`).run();

db.prepare('INSERT OR IGNORE INTO pomodoro_settings (id) VALUES (1)').run();

module.exports = db;
