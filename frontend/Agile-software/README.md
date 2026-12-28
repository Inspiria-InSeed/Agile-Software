# Agile Software

Responsive project workspace for team leads to review project progress, user stories, tasks, sprints, teams, and documentation.

## Run locally

```sh
npm install
npm run dev
```

The development server proxies `/api` requests to `http://127.0.0.1:3001`. Build the production bundle with `npm run build`; run ESLint with `npm run lint`.

## Workspace pages

- `/workspace` — team-leader dashboard
- `/workspace/project` — project overview and the User stories, Tasks, Teams, and Documentation tabs
- `/teams` and `/settings` — team directory and account settings

Task and story views read through the API modules in `src/api/`. The current task/story demo state persists in browser storage; replace these API implementations with the deployed service when connecting a backend. Page sections derive their counts and progress from API results.

## Responsive behavior

The app switches to a slide-out navigation below 900px, presents team, task, story, and account rows as labeled cards on narrow phones, and keeps wider tables in touch- and keyboard-scrollable regions. Sign-in, registration, and verification forms switch to a fluid layout below 600px. Auth styles live in `src/pages/auth/design.css`; workspace layout and data-table rules live in `src/index.css`.
