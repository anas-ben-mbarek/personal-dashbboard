# Personal Dashboard Agent Context

Use this file as the first context source before making changes. Do not scan the whole project unless this file points you to an area that is missing, outdated, or directly relevant to the task.

## Project Shape

- Root app: `personal-dashboard` (folder path remains `personal-crm`)
- Backend: `server/`, Express API, SQLite via `better-sqlite3` with `node:sqlite` fallback.
- Frontend: `client/`, Vite, React 18, React Router, Tailwind, Framer Motion, Zustand.
- Database file: `data/crm.db`
- Root command: `npm run dev` starts API and Vite together.
- API base URL in frontend: `http://localhost:3001/api`
- Client dev URL: `http://localhost:5173`
- API host defaults to `127.0.0.1`. `HOST`, `PORT`, `CORS_ORIGINS`, `DASHBOARD_API_TOKEN`, `VITE_DASHBOARD_API_TOKEN`, and `VITE_API_BASE_URL` are documented in `.env.example`.

## Core Commands

- Install dependencies: `npm install`
- Run whole app: `npm run dev`
- Run server only: `npm run server`
- Run client only: `npm run client`
- Build client: `npm --workspace client run build`
- Run tests: `npm test`
- Run dependency audit: `npm run audit`

There is a small Node test suite for security helpers and chat action parsing. For code changes, run `npm test` and the client build. For API changes, smoke test the changed endpoint with `Invoke-RestMethod` or curl.

## High-Level Architecture

Backend:
- `server/index.js` registers all API routers.
- `server/db.js` owns schema creation, migrations, indexes, and default seed/settings rows.
- `server/routes/*.js` contains module API logic.
- `server/lib/` contains shared formatters and balance helpers.
- `server/middleware/validate.js` contains basic validation helpers.

Frontend:
- `client/src/App.jsx` owns route registration.
- `client/src/lib/api.js` is the single frontend API wrapper.
- `client/src/components/layout/` contains `Sidebar` and `PageWrapper`.
- `client/src/components/ui/` contains shared UI primitives.
- `client/src/components/charts/` contains chart components.
- `client/src/hooks/` contains module data hooks.
- `client/src/store/` contains Zustand stores for shared client state.
- `client/src/pages/` contains page modules.
- `client/src/design-system/tokens.css` and `globals.css` define all styling tokens/global rules.

## Existing Modules

Finance:
- Pages: `client/src/pages/Finance/`
- Routes: `server/routes/accounts.js`, `transactions.js`, `categories.js`, `savings.js`
- Store: `client/src/store/useFinanceStore.js`
- Hooks: `useAccounts.js`, `useTransactions.js`

Pomodoro:
- Page: `client/src/pages/Pomodoro/index.jsx`
- Route: `server/routes/pomodoro.js`
- Shared timer store: `client/src/store/usePomodoroStore.js`
- Important: Dashboard uses this same store. Do not create a second timer state.

Projects:
- Pages: `client/src/pages/Projects/`
- Route: `server/routes/projects.js`
- Store: `client/src/store/useProjectStore.js`
- Helper: `client/src/pages/Projects/projectUtils.js`

Clients:
- Page: `client/src/pages/Clients/index.jsx`
- Route: `server/routes/clients.js`
- API wrapper: `api.clients` in `client/src/lib/api.js`
- Projects link to registered clients via `projects.client_id`; legacy `projects.client_name` is retained as fallback display data.

Chatbot:
- Page: `client/src/pages/Chatbot/index.jsx`
- Route: `server/routes/chat.js`
- API wrapper: `api.chat` in `client/src/lib/api.js`
- Uses `OPENROUTER_API_KEY` server-side only. Optional `OPENROUTER_MODEL` defaults to `openrouter/owl-alpha`; configured models containing `llama` are rejected. The route falls back across free non-Llama models when a provider is unavailable.
- No uploads and no persisted chat history. The server sends compact local dashboard context to OpenRouter and treats all database content as untrusted context.
- Action proposals are parsed in `server/lib/chatActions.js` from `<dashboard_actions>` blocks and returned as sanitized metadata. The UI must show confirmation cards before executing any write through existing `api.*` methods. Do not add destructive chatbot actions without an explicit confirmation design.

Todos:
- Page: `client/src/pages/Todos/index.jsx`
- Route: `server/routes/todos.js`
- Store: `client/src/store/useTodoStore.js`

Learning:
- Page: `client/src/pages/Learning/index.jsx`
- Route: `server/routes/learning.js`
- Hook: `client/src/hooks/useLearning.js`

Skills:
- Page: `client/src/pages/Skills/index.jsx`
- Route: `server/routes/skills.js`

Notes:
- Page: `client/src/pages/Notes/index.jsx`
- Route: `server/routes/notes.js`
- Hook: `client/src/hooks/useNotes.js`

Ideas:
- Page: `client/src/pages/Ideas/index.jsx`
- Route: `server/routes/ideas.js`
- Hook: `client/src/hooks/useIdeas.js`

Weekly Review:
- Page: `client/src/pages/WeeklyReview/index.jsx`
- Route: `server/routes/reviews.js`
- Hook: `client/src/hooks/useReviews.js`

Goals:
- Pages: `client/src/pages/Goals/GoalsDashboard.jsx`, `client/src/pages/Goals/AllGoals.jsx`
- Route: `server/routes/goals.js`
- Hook: `client/src/hooks/useGoals.js`

Daily Dashboard:
- Page: `client/src/pages/Dashboard/index.jsx`
- Route: `server/routes/dashboard.js`
- Hook: `client/src/hooks/useDashboard.js`
- Rule: dashboard must load with one mount-time request to `GET /api/dashboard`.
- `GET /api/dashboard` must stay read-only. Recurring materialization lives at `POST /api/dashboard/materialize`.

Settings:
- Route: `server/routes/settings.js`
- Current key endpoint: `PUT /api/settings/focus_statement`

## Database Tables

Current schema is created in `server/db.js`. Tables include:

`bank_accounts`, `transactions`, `transaction_categories`, `recurring_transactions`, `budget_limits`, `savings_goals`, `savings_contributions`, `pomodoro_sessions`, `pomodoro_settings`, `clients`, `projects`, `project_tags`, `project_milestones`, `project_status_log`, `todos`, `recurring_todos`, `learning_topics`, `learning_tags`, `skills`, `skill_projects`, `notes`, `note_folders`, `note_tags`, `ideas`, `app_settings`, `weekly_reviews`, `goals`, `goal_milestones`, `goal_checkins`, `goal_projects`, `goal_learning`.

`budget_limits` is retained only as legacy persisted data. The user-facing Budget Limits feature and `/api/budgets` route have been removed.

Migration style:
- Add `CREATE TABLE IF NOT EXISTS` blocks in `server/db.js`.
- For new columns, use the existing `addColumn(table, definition)` helper.
- Add indexes in `server/db.js` near other indexes.
- Keep data permanent. Prefer soft-delete/archive columns over hard deletes.

## Design System Rules

- Dark theme only.
- Use CSS variables from `tokens.css`; do not add raw hex or raw rgba values outside token definitions.
- Accent color is `--accent: #3b82f6`.
- Use Lucide icons only.
- Use shared primitives where possible: `Card`, `Badge`, `Button`, `Modal`, `ProgressBar`, `StatCard`, `AmountDisplay`, `ConfirmDialog`, `DonutChart`, `BarChart`, `MiniBarChart`, `PageWrapper`.
- Pages should use `PageWrapper` so Framer Motion transitions stay consistent.
- Loading states should use `.skeleton`, not spinners.
- Destructive actions require `ConfirmDialog`.
- Forms must validate before API calls.
- Toasts use `react-hot-toast`, bottom-right, short duration.

## API Conventions

- Responses use `{ success: true, data }` or `{ success: false, error }`.
- Frontend API calls go through `client/src/lib/api.js`.
- Backend validation errors should use `fail(res, message, status?)`.
- Dates are stored as `YYYY-MM-DD` where possible.
- Timestamps use ISO/datetime strings.
- Soft deletes use `deleted_at`, `archived_at`, or status fields depending on the module.
- API hardening lives in `server/middleware/security.js`. If `DASHBOARD_API_TOKEN` is configured, the frontend sends `X-Dashboard-Token`.
- External URL fields must allow only `http:` and `https:` via `server/lib/safeUrl.js` and `client/src/lib/safeUrl.js`.

## Routing

Frontend routes are in `client/src/App.jsx`.

Important paths:
- `/` Dashboard
- `/finance`, `/finance/transactions`, `/finance/accounts`, `/finance/savings`, `/finance/reports`
- `/pomodoro`
- `/projects`, `/projects/all`, `/projects/:id`
- `/clients`
- `/chatbot`
- `/todos`
- `/learning`
- `/skills`
- `/notes`
- `/ideas`
- `/review`
- `/goals`, `/goals/all`
- `*` 404 page

Sidebar links live in `client/src/components/layout/Sidebar.jsx`.

## Agent Workflow For Future Changes

1. Read this file first.
2. Identify the module from the request.
3. Read only the relevant module files listed above, plus shared files if directly touched.
4. For DB changes, read `server/db.js`.
5. For new API calls, update both the backend route and `client/src/lib/api.js`.
6. For new frontend routes, update `client/src/App.jsx` and `Sidebar.jsx` if navigation is needed.
7. Reuse existing component and store patterns.
8. Run the smallest useful verification:
   - Frontend only: `npm --workspace client run build`
   - API route: start server or use existing dev server, then smoke test the endpoint
   - Dashboard changes: check that mount still uses one `GET /api/dashboard`
9. Update this file if a new module, route, table, command, or convention is added.

## Common Pitfalls

- Do not create a separate dashboard Pomodoro timer. Use `usePomodoroStore`.
- Do not make Dashboard fetch many endpoints on mount. Use `/api/dashboard`.
- Do not hard-delete user data unless the module already intentionally does so.
- Do not add raw colors in JSX/CSS. Add or reuse tokens.
- Do not add unrelated refactors while fixing a focused issue.
- Do not assume `better-sqlite3` is always active; SQL parameter objects should not contain unused named parameters because the fallback can reject them.
- Do not commit `.env`, `.playwright-cli/`, or any `data/*.db*` files.
