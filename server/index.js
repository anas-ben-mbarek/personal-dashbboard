const cors = require('cors');
const express = require('express');
const helmet = require('helmet');
require('dotenv').config();
const {
  assertSafeServerConfig,
  createApiTokenMiddleware,
  createRateLimiter,
  parseAllowedOrigins
} = require('./middleware/security');

require('./db');

const accounts = require('./routes/accounts');
const categories = require('./routes/categories');
const chat = require('./routes/chat');
const clients = require('./routes/clients');
const dashboard = require('./routes/dashboard');
const goals = require('./routes/goals');
const ideas = require('./routes/ideas');
const learning = require('./routes/learning');
const notes = require('./routes/notes');
const pomodoro = require('./routes/pomodoro');
const projects = require('./routes/projects');
const reviews = require('./routes/reviews');
const savings = require('./routes/savings');
const settings = require('./routes/settings');
const skills = require('./routes/skills');
const todos = require('./routes/todos');
const transactions = require('./routes/transactions');

const app = express();
const port = Number(process.env.PORT || 3001);
const host = String(process.env.HOST || '127.0.0.1').trim();
const allowedOrigins = parseAllowedOrigins(process.env.CORS_ORIGINS);

assertSafeServerConfig({ host, token: process.env.DASHBOARD_API_TOKEN });

app.use(helmet());
app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
      return callback(new Error('Origin is not allowed by CORS'));
    }
  })
);
app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (req, res) => {
  res.json({ success: true, data: { status: 'ok' } });
});

app.use('/api', createRateLimiter());
app.use('/api', createApiTokenMiddleware());

app.use('/api/accounts', accounts);
app.use('/api/dashboard', dashboard);
app.use('/api/transactions', transactions);
app.use('/api/categories', categories);
app.use('/api/chat', chat);
app.use('/api/clients', clients);
app.use('/api/savings', savings);
app.use('/api/pomodoro', pomodoro);
app.use('/api/projects', projects);
app.use('/api/todos', todos);
app.use('/api/learning', learning);
app.use('/api/reviews', reviews);
app.use('/api/goals', goals);
app.use('/api/settings', settings);
app.use('/api/skills', skills);
app.use('/api/notes', notes);
app.use('/api/ideas', ideas);

app.use((req, res) => {
  res.status(404).json({ success: false, error: 'Route not found' });
});

app.use((error, req, res, next) => {
  console.error(error);
  res.status(500).json({ success: false, error: 'Internal server error' });
});

app.listen(port, host, () => {
  console.log(`Personal CRM API running on http://${host}:${port}`);
});
