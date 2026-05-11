const express = require('express');
const db = require('../db');
const { fail, oneOf, requiredFields } = require('../middleware/validate');

const router = express.Router();
const CATEGORY_TYPES = ['earning', 'spending', 'both'];

router.get('/', (req, res) => {
  const { type } = req.query;
  const rows = type
    ? db
        .prepare(`
          SELECT * FROM transaction_categories
          WHERE type = ? OR type = 'both'
          ORDER BY is_default DESC, name ASC
        `)
        .all(type)
    : db.prepare('SELECT * FROM transaction_categories ORDER BY is_default DESC, type, name').all();
  res.json({ success: true, data: rows });
});

router.post(
  '/',
  requiredFields(['name', 'type']),
  oneOf('type', CATEGORY_TYPES),
  (req, res) => {
    try {
      const info = db
        .prepare('INSERT INTO transaction_categories (name, type, is_default) VALUES (?, ?, 0)')
        .run(req.body.name.trim(), req.body.type);
      const category = db
        .prepare('SELECT * FROM transaction_categories WHERE id = ?')
        .get(info.lastInsertRowid);
      res.status(201).json({ success: true, data: category });
    } catch (error) {
      if (error.code === 'SQLITE_CONSTRAINT_UNIQUE') {
        return fail(res, 'Category already exists');
      }
      throw error;
    }
  }
);

module.exports = router;
