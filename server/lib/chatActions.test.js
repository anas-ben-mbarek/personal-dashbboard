const assert = require('node:assert/strict');
const test = require('node:test');
const { parseAssistantActionResponse } = require('./chatActions');

test('extracts valid action proposals from assistant response', () => {
  const result = parseAssistantActionResponse(`
I can set that up.

<dashboard_actions>
{
  "actions": [
    {
      "type": "todo.create",
      "label": "Create todo",
      "payload": {
        "title": "Review project health",
        "priority": "Urgent",
        "category": "Work",
        "date": "2026-05-11",
        "time_estimate": 25
      }
    },
    {
      "type": "settings.focus_statement.update",
      "label": "Update focus",
      "payload": {
        "value": "Ship the dashboard action layer"
      }
    }
  ]
}
</dashboard_actions>
`);

  assert.equal(result.message, 'I can set that up.');
  assert.equal(result.actions.length, 2);
  assert.equal(result.actions[0].type, 'todo.create');
  assert.deepEqual(result.actions[0].payload, {
    title: 'Review project health',
    priority: 'Urgent',
    category: 'Work',
    date: '2026-05-11',
    time_estimate: 25
  });
  assert.equal(result.actions[1].payload.value, 'Ship the dashboard action layer');
});

test('drops unknown actions and invalid payload fields', () => {
  const result = parseAssistantActionResponse(`
Done.
<dashboard_actions>
{
  "actions": [
    {
      "type": "todo.delete",
      "label": "Delete everything",
      "payload": { "id": 1 }
    },
    {
      "type": "project.create",
      "label": "Create project",
      "payload": {
        "name": "A valid project",
        "priority": "Impossible",
        "category": "Personal",
        "deadline": "tomorrow",
        "tags": ["alpha", "alpha", " beta "]
      }
    }
  ]
}
</dashboard_actions>
`);

  assert.equal(result.actions.length, 1);
  assert.equal(result.actions[0].type, 'project.create');
  assert.deepEqual(result.actions[0].payload, {
    name: 'A valid project',
    priority: 'Medium',
    category: 'Personal',
    status: 'Planning',
    tags: ['alpha', 'beta']
  });
});

test('returns plain message when action json is malformed', () => {
  const result = parseAssistantActionResponse('No action.<dashboard_actions>{ nope }</dashboard_actions>');

  assert.equal(result.message, 'No action.');
  assert.deepEqual(result.actions, []);
});
