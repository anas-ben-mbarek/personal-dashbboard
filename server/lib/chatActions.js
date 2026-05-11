const ACTION_BLOCK_PATTERN = /<dashboard_actions>\s*([\s\S]*?)\s*<\/dashboard_actions>/i;
const ACTION_BLOCKS_PATTERN = /<dashboard_actions>[\s\S]*?<\/dashboard_actions>/gi;
const { normalizeExternalUrl, normalizeUrlList } = require('./safeUrl');
const MAX_ACTIONS = 3;
const MAX_TEXT = 500;

const TODO_PRIORITIES = ['Normal', 'Urgent'];
const TODO_CATEGORIES = ['Work', 'Personal', 'Errands', 'Learning'];
const PROJECT_STATUSES = ['Planning', 'In Progress', 'Blocked', 'On Hold', 'Done', 'Cancelled'];
const PROJECT_PRIORITIES = ['Low', 'Medium', 'High', 'Critical'];
const PROJECT_CATEGORIES = ['Freelance', 'Personal', 'Open Source', 'Learning Project'];
const IDEA_STATUSES = ['Raw Idea', 'Researching', 'Validated', 'Rejected', 'Converted to Project'];
const IDEA_CATEGORIES = ['App', 'Business', 'Content', 'Tool', 'Feature', 'Other'];

function text(value, { fallback = '', max = MAX_TEXT } = {}) {
  if (value === undefined || value === null) return fallback;
  const compact = String(value).replace(/\0/g, '').trim();
  if (!compact) return fallback;
  return compact.length > max ? compact.slice(0, max) : compact;
}

function nullableText(value, max = MAX_TEXT) {
  const next = text(value, { fallback: '', max });
  return next || undefined;
}

function enumValue(value, allowed, fallback) {
  return allowed.includes(value) ? value : fallback;
}

function positiveInteger(value) {
  if (value === undefined || value === null || value === '') return undefined;
  const number = Number(value);
  return Number.isInteger(number) && number > 0 ? number : undefined;
}

function finiteNumber(value) {
  if (value === undefined || value === null || value === '') return undefined;
  const number = Number(value);
  return Number.isFinite(number) ? number : undefined;
}

function dateValue(value) {
  const next = text(value, { fallback: '', max: 10 });
  return /^\d{4}-\d{2}-\d{2}$/.test(next) ? next : undefined;
}

function booleanValue(value) {
  if (typeof value === 'boolean') return value;
  if (value === 1 || value === '1' || value === 'true') return true;
  if (value === 0 || value === '0' || value === 'false') return false;
  return undefined;
}

function uniqueTextList(value, maxItems = 8) {
  if (!Array.isArray(value)) return undefined;
  const seen = new Set();
  const items = [];
  value.forEach((item) => {
    const cleaned = text(item, { fallback: '', max: 80 });
    const key = cleaned.toLowerCase();
    if (cleaned && !seen.has(key)) {
      seen.add(key);
      items.push(cleaned);
    }
  });
  return items.length ? items.slice(0, maxItems) : undefined;
}

function uniqueUrlList(value, maxItems = 5) {
  const urls = normalizeUrlList(value);
  return urls.length ? urls.slice(0, maxItems) : undefined;
}

function withOptional(target, key, value) {
  if (value !== undefined && value !== null) target[key] = value;
  return target;
}

function normalizeTodoCreate(payload) {
  const title = text(payload.title, { max: 180 });
  if (!title) return null;
  const next = {
    title,
    priority: enumValue(payload.priority, TODO_PRIORITIES, 'Normal'),
    category: enumValue(payload.category, TODO_CATEGORIES, 'Work')
  };
  withOptional(next, 'date', dateValue(payload.date));
  withOptional(next, 'time_estimate', positiveInteger(payload.time_estimate));
  withOptional(next, 'project_id', positiveInteger(payload.project_id));
  return next;
}

function normalizeNoteCreate(payload) {
  const title = text(payload.title, { fallback: 'Untitled Note', max: 180 });
  const next = {
    title,
    content: text(payload.content, { fallback: '', max: 5000 })
  };
  withOptional(next, 'folder_id', positiveInteger(payload.folder_id));
  withOptional(next, 'project_id', positiveInteger(payload.project_id));
  withOptional(next, 'pinned', booleanValue(payload.pinned));
  return next;
}

function normalizeIdeaCreate(payload) {
  const title = text(payload.title, { max: 180 });
  if (!title) return null;
  const next = {
    title,
    status: enumValue(payload.status, IDEA_STATUSES, 'Raw Idea'),
    category: enumValue(payload.category, IDEA_CATEGORIES, 'App'),
    excitement: positiveInteger(payload.excitement) || 3,
    notes: text(payload.notes, { fallback: '', max: 2000 })
  };
  if (next.excitement > 5) next.excitement = 5;
  withOptional(next, 'description', nullableText(payload.description, 1200));
  withOptional(next, 'problem_solved', nullableText(payload.problem_solved, 700));
  withOptional(next, 'reference_links', uniqueUrlList(payload.reference_links, 5));
  withOptional(next, 'project_id', positiveInteger(payload.project_id));
  return next;
}

function normalizeProjectCreate(payload) {
  const name = text(payload.name, { max: 180 });
  if (!name) return null;
  const next = {
    name,
    priority: enumValue(payload.priority, PROJECT_PRIORITIES, 'Medium'),
    category: enumValue(payload.category, PROJECT_CATEGORIES, 'Personal'),
    status: enumValue(payload.status, PROJECT_STATUSES, 'Planning')
  };
  withOptional(next, 'description', nullableText(payload.description, 1600));
  withOptional(next, 'client_id', positiveInteger(payload.client_id));
  withOptional(next, 'client_name', nullableText(payload.client_name, 180));
  withOptional(next, 'revenue', finiteNumber(payload.revenue));
  withOptional(next, 'start_date', dateValue(payload.start_date));
  withOptional(next, 'deadline', dateValue(payload.deadline));
  withOptional(next, 'repo_url', normalizeExternalUrl(payload.repo_url));
  withOptional(next, 'live_url', normalizeExternalUrl(payload.live_url));
  withOptional(next, 'tags', uniqueTextList(payload.tags));
  return next;
}

function normalizeFocusStatementUpdate(payload) {
  const value = text(payload.value || payload.focus_statement, { max: 120 });
  if (!value) return null;
  return { value };
}

const NORMALIZERS = {
  'todo.create': normalizeTodoCreate,
  'note.create': normalizeNoteCreate,
  'idea.create': normalizeIdeaCreate,
  'project.create': normalizeProjectCreate,
  'settings.focus_statement.update': normalizeFocusStatementUpdate
};

function normalizeAction(action, index) {
  if (!action || typeof action !== 'object') return null;
  const type = text(action.type, { max: 80 });
  const normalizePayload = NORMALIZERS[type];
  if (!normalizePayload || !action.payload || typeof action.payload !== 'object') return null;
  const payload = normalizePayload(action.payload);
  if (!payload) return null;
  return {
    id: `${type}-${index}`,
    type,
    label: text(action.label, { fallback: defaultLabel(type), max: 80 }),
    payload
  };
}

function defaultLabel(type) {
  return {
    'todo.create': 'Create todo',
    'note.create': 'Create note',
    'idea.create': 'Create idea',
    'project.create': 'Create project',
    'settings.focus_statement.update': 'Update focus statement'
  }[type] || 'Run action';
}

function parseActions(rawJson) {
  try {
    const parsed = JSON.parse(rawJson);
    const actions = Array.isArray(parsed?.actions) ? parsed.actions : [];
    return actions
      .map(normalizeAction)
      .filter(Boolean)
      .slice(0, MAX_ACTIONS);
  } catch (error) {
    return [];
  }
}

function parseAssistantActionResponse(reply) {
  const raw = typeof reply === 'string' ? reply : '';
  const match = raw.match(ACTION_BLOCK_PATTERN);
  const message = raw.replace(ACTION_BLOCKS_PATTERN, '').trim();
  const actions = match ? parseActions(match[1]) : [];
  return {
    message: message || (actions.length ? 'I prepared these actions for review.' : ''),
    actions
  };
}

module.exports = {
  parseAssistantActionResponse
};
