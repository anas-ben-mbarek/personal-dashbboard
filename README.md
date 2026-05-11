# Personal Dashboard

A local-first personal dashboard for finance, projects, clients, todos, notes, goals, learning, skills, ideas, weekly reviews, Pomodoro tracking, and an optional OpenRouter-powered assistant.

## Security Model

This app is designed for local use. The API binds to `127.0.0.1` by default and local SQLite data is ignored by Git.

For stronger local protection, set `DASHBOARD_API_TOKEN` and the matching `VITE_DASHBOARD_API_TOKEN`. A token is required automatically when `NODE_ENV=production` or when binding the API outside localhost.

Do not commit `.env` or files under `data/*.db`.

## Requirements

- Node.js 24 or newer
- npm

## Setup

```bash
npm install
cp .env.example .env
```

Edit `.env` and replace `change-me-to-a-long-random-token` with a long random value.

The AI assistant is optional. To enable it, set `OPENROUTER_API_KEY` in `.env`.

## Run Locally

```bash
npm run dev
```

Default URLs:

- Client: `http://localhost:5173`
- API: `http://127.0.0.1:3001/api`

SQLite files are created under `data/` and are intentionally ignored by Git.

## Useful Commands

```bash
npm run build
npm test
npm run audit
npm start
```

## Publishing Notes

This repository should be published without:

- `.env`
- `data/*.db`
- `data/*.db-*`
- `client/dist/`
- `node_modules/`
- `.playwright-cli/`

If a secret was ever committed or shared, rotate it before publishing.
