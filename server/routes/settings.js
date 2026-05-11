const express = require('express');
const db = require('../db');
const { fail } = require('../middleware/validate');

const router = express.Router();

function setSetting(key, value) {
  db.prepare(`
    INSERT INTO app_settings (key, value)
    VALUES (?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value
  `).run(key, value);
}

router.put('/focus_statement', (req, res) => {
  const value = String(req.body.value ?? req.body.focus_statement ?? '').trim();
  if (value.length > 120) return fail(res, 'focus_statement must be 120 characters or less');
  setSetting('focus_statement', value);
  res.json({ success: true, data: { key: 'focus_statement', value } });
});

router.patch('/focus_statement', (req, res) => {
  const value = String(req.body.value ?? req.body.focus_statement ?? '').trim();
  if (value.length > 120) return fail(res, 'focus_statement must be 120 characters or less');
  setSetting('focus_statement', value);
  res.json({ success: true, data: { key: 'focus_statement', value } });
});

module.exports = router;
