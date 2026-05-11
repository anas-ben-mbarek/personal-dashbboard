const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3001/api';
const API_TOKEN = import.meta.env.VITE_DASHBOARD_API_TOKEN || '';

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(API_TOKEN ? { 'X-Dashboard-Token': API_TOKEN } : {}),
      ...(options.headers || {})
    },
    ...options
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload.success === false) {
    throw new Error(payload.error || 'Request failed');
  }
  return payload.data;
}

function query(params) {
  const search = new URLSearchParams();
  Object.entries(params || {}).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') search.set(key, value);
  });
  const text = search.toString();
  return text ? `?${text}` : '';
}

export const api = {
  accounts: {
    list: () => request('/accounts'),
    create: (body) => request('/accounts', { method: 'POST', body: JSON.stringify(body) }),
    update: (id, body) => request(`/accounts/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
    archive: (id) => request(`/accounts/${id}`, { method: 'DELETE' }),
    monthlyBalances: (month) => request(`/accounts/monthly-balances${query({ month })}`)
  },
  dashboard: {
    get: () => request('/dashboard'),
    materialize: () => request('/dashboard/materialize', { method: 'POST' })
  },
  settings: {
    updateFocusStatement: (value) =>
      request('/settings/focus_statement', { method: 'PUT', body: JSON.stringify({ value }) })
  },
  categories: {
    list: (params) => request(`/categories${query(params)}`),
    create: (body) => request('/categories', { method: 'POST', body: JSON.stringify(body) })
  },
  chat: {
    send: (messages) => request('/chat', { method: 'POST', body: JSON.stringify({ messages }) })
  },
  clients: {
    list: (params) => request(`/clients${query(params)}`),
    get: (id) => request(`/clients/${id}`),
    create: (body) => request('/clients', { method: 'POST', body: JSON.stringify(body) }),
    update: (id, body) => request(`/clients/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
    archive: (id) => request(`/clients/${id}`, { method: 'DELETE' })
  },
  transactions: {
    list: (params) => request(`/transactions${query(params)}`),
    create: (body) => request('/transactions', { method: 'POST', body: JSON.stringify(body) }),
    update: (id, body) => request(`/transactions/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
    remove: (id) => request(`/transactions/${id}`, { method: 'DELETE' }),
    summary: (month) => request(`/transactions/summary${query({ month })}`),
    daily: (month) => request(`/transactions/daily${query({ month })}`)
  },
  savings: {
    list: () => request('/savings'),
    create: (body) => request('/savings', { method: 'POST', body: JSON.stringify(body) }),
    update: (id, body) => request(`/savings/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
    contribute: (id, body) =>
      request(`/savings/${id}/contribute`, { method: 'POST', body: JSON.stringify(body) }),
    archive: (id) => request(`/savings/${id}`, { method: 'DELETE' })
  },
  learning: {
    list: (params) => request(`/learning${query(params)}`),
    get: (id) => request(`/learning/${id}`),
    create: (body) => request('/learning', { method: 'POST', body: JSON.stringify(body) }),
    update: (id, body) => request(`/learning/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
    remove: (id) => request(`/learning/${id}`, { method: 'DELETE' }),
    stats: () => request('/learning/stats'),
    sessions: (id) => request(`/learning/${id}/sessions`),
    addTag: (id, body) => request(`/learning/tags/${id}`, { method: 'POST', body: JSON.stringify(body) }),
    removeTag: (tagId) => request(`/learning/tags/${tagId}`, { method: 'DELETE' })
  },
  pomodoro: {
    settings: () => request('/pomodoro/settings'),
    updateSettings: (body) => request('/pomodoro/settings', { method: 'PUT', body: JSON.stringify(body) }),
    createSession: (body) => request('/pomodoro/sessions', { method: 'POST', body: JSON.stringify(body) }),
    sessions: (params) => request(`/pomodoro/sessions${query(params)}`),
    stats: () => request('/pomodoro/stats')
  },
  projects: {
    list: (params) => request(`/projects${query(params)}`),
    get: (id) => request(`/projects/${id}`),
    create: (body) => request('/projects', { method: 'POST', body: JSON.stringify(body) }),
    update: (id, body) => request(`/projects/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
    archive: (id) => request(`/projects/${id}`, { method: 'DELETE' }),
    stats: () => request('/projects/stats'),
    sessions: (id) => request(`/projects/${id}/sessions`),
    milestones: (id) => request(`/projects/${id}/milestones`),
    createMilestone: (id, body) =>
      request(`/projects/${id}/milestones`, { method: 'POST', body: JSON.stringify(body) }),
    updateMilestone: (id, body) =>
      request(`/projects/milestones/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
    deleteMilestone: (id) => request(`/projects/milestones/${id}`, { method: 'DELETE' })
  },
  todos: {
    list: (date) => request(`/todos${query({ date })}`),
    create: (body) => request('/todos', { method: 'POST', body: JSON.stringify(body) }),
    update: (id, body) => request(`/todos/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
    remove: (id) => request(`/todos/${id}`, { method: 'DELETE' }),
    recurring: () => request('/todos/recurring'),
    createRecurring: (body) => request('/todos/recurring', { method: 'POST', body: JSON.stringify(body) }),
    updateRecurring: (id, body) =>
      request(`/todos/recurring/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
    deleteRecurring: (id) => request(`/todos/recurring/${id}`, { method: 'DELETE' }),
    stats: () => request('/todos/stats'),
    spawnRecurring: () => request('/todos/spawn-recurring', { method: 'POST' })
  },
  reviews: {
    list: (params) => request(`/reviews${query(params)}`),
    current: () => request('/reviews/current'),
    get: (weekStart) => request(`/reviews/${weekStart}`),
    save: (weekStart, body) => request(`/reviews/${weekStart}`, { method: 'PUT', body: JSON.stringify(body) }),
    weekData: (weekStart) => request(`/reviews/week-data/${weekStart}`)
  },
  goals: {
    list: (params) => request(`/goals${query(params)}`),
    get: (id) => request(`/goals/${id}`),
    create: (body) => request('/goals', { method: 'POST', body: JSON.stringify(body) }),
    update: (id, body) => request(`/goals/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
    drop: (id) => request(`/goals/${id}`, { method: 'DELETE' }),
    addMilestone: (id, body) =>
      request(`/goals/${id}/milestones`, { method: 'POST', body: JSON.stringify(body) }),
    updateMilestone: (id, body) =>
      request(`/goals/milestones/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
    deleteMilestone: (id) => request(`/goals/milestones/${id}`, { method: 'DELETE' }),
    addCheckin: (id, body) =>
      request(`/goals/${id}/checkins`, { method: 'POST', body: JSON.stringify(body) }),
    checkins: (id) => request(`/goals/${id}/checkins`),
    linkProject: (id, projectId) => request(`/goals/${id}/projects/${projectId}`, { method: 'POST' }),
    unlinkProject: (id, projectId) => request(`/goals/${id}/projects/${projectId}`, { method: 'DELETE' }),
    linkLearning: (id, topicId) => request(`/goals/${id}/learning/${topicId}`, { method: 'POST' }),
    unlinkLearning: (id, topicId) => request(`/goals/${id}/learning/${topicId}`, { method: 'DELETE' }),
    stats: () => request('/goals/stats')
  },
  skills: {
    list: (params) => request(`/skills${query(params)}`),
    create: (body) => request('/skills', { method: 'POST', body: JSON.stringify(body) }),
    update: (id, body) => request(`/skills/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
    remove: (id) => request(`/skills/${id}`, { method: 'DELETE' }),
    linkProject: (id, body) => request(`/skills/${id}/projects`, { method: 'POST', body: JSON.stringify(body) }),
    unlinkProject: (id, projectId) => request(`/skills/${id}/projects/${projectId}`, { method: 'DELETE' }),
    stats: () => request('/skills/stats')
  },
  notes: {
    list: (params) => request(`/notes${query(params)}`),
    get: (id) => request(`/notes/${id}`),
    create: (body) => request('/notes', { method: 'POST', body: JSON.stringify(body) }),
    update: (id, body) => request(`/notes/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
    remove: (id) => request(`/notes/${id}`, { method: 'DELETE' }),
    folders: () => request('/notes/folders'),
    createFolder: (body) => request('/notes/folders', { method: 'POST', body: JSON.stringify(body) }),
    deleteFolder: (id) => request(`/notes/folders/${id}`, { method: 'DELETE' }),
    addTag: (id, body) => request(`/notes/tags/${id}`, { method: 'POST', body: JSON.stringify(body) }),
    removeTag: (tagId) => request(`/notes/tags/${tagId}`, { method: 'DELETE' }),
    byProject: (projectId) => request(`/notes/by-project/${projectId}`)
  },
  ideas: {
    list: (params) => request(`/ideas${query(params)}`),
    archived: (params) => request(`/ideas/archived${query(params)}`),
    create: (body) => request('/ideas', { method: 'POST', body: JSON.stringify(body) }),
    update: (id, body) => request(`/ideas/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
    archive: (id) => request(`/ideas/${id}`, { method: 'DELETE' }),
    convert: (id) => request(`/ideas/${id}/convert`, { method: 'POST' })
  }
};
