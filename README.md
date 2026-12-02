# Agile Software — iNSEED

**A student-led agile project management platform for Inspiria Knowledge Campus.**

Agile Software is being developed under **iNSEED**, Inspiria's student innovation platform, to help students collaborate on real-world projects, organize their work and turn ideas into meaningful solutions. The project aims to bring agile planning, team collaboration, progress tracking, reporting and AI-assisted insights into one connected workspace for students, team leaders and teachers.

[Visit the iNSEED website](https://inspiria-inseed.github.io/Agile-Software/) · [Backend](backend/) · [Analytics engine](data_engine/) · [Development branch](https://github.com/Inspiria-InSeed/Agile-Software/tree/development)

![Status](https://img.shields.io/badge/status-active%20development-blue) ![Frontend](https://img.shields.io/badge/frontend-React%20%2B%20TypeScript-087ea4) ![Backend](https://img.shields.io/badge/backend-NestJS-e0234e) ![Database](https://img.shields.io/badge/database-PostgreSQL%20%2B%20Prisma-336791) ![Analytics](https://img.shields.io/badge/analytics-Python%20%2B%20pandas-3776ab)

> **Development status:** The public iNSEED website, backend foundation, database baseline and initial Teacher provisioning are implemented. The core agile workspace, authentication APIs and integrated analytics/AI features are still under development.

## Project vision

The platform is designed around three participant roles:

| Role | Intended responsibility |
| --- | --- |
| Teacher | Oversee accounts, teams, projects, approvals and academic progress. |
| Team Leader | Coordinate the team, plan and assign work, monitor delivery and review submissions within the team's scope. |
| Student | Collaborate on assigned projects, update work, submit deliverables and respond to feedback. |

The planned workspace will support Scrum and Kanban, issue tracking (Epics, Stories, Tasks and Bugs), backlogs and sprints, work reviews, releases, objectives and key results, roadmaps, calendars, documents, notifications, basic automation and reporting. AI assistance is intended to provide authorized, read-only insights into project information.

## What's implemented

| Component | Current state |
| --- | --- |
| iNSEED website | Responsive Home, About Us and Contact sections; shared navigation, scroll effects and an EmailJS contact form with Google reCAPTCHA integration. |
| Agile application frontend | Directory reserved for the core project management interface. |
| Backend REST API | NestJS foundation, `/api` prefix, Swagger documentation, DTO validation, standardized error handling, configurable CORS, sample filtering and pagination. |
| Database | Reviewed 23-table PostgreSQL schema, Prisma Client integration and version-controlled migrations. |
| Initial Teacher provisioning (T011) | Interactive CLI, normalized email, masked password entry, Argon2id hashing and transactional protection against duplicate initial Teacher creation. |
| Analytics engine | Standalone Python/pandas prototype for sprint performance, workload, priority, overdue-task and sprint-comparison analysis using sample data. |
| AI chatbot | Reserved module; implementation and secure backend integration are planned. |
| Continuous integration | GitHub Actions for backend linting, TypeScript checks, builds and automated tests; separate workflow for the public website. |

## Technology stack

| Layer | Technologies |
| --- | --- |
| Public website | React, TypeScript, Vite, Tailwind CSS, React Router, Lucide icons |
| Backend | Node.js, NestJS, TypeScript, REST, Swagger/OpenAPI |
| Database | Neon-hosted PostgreSQL, Prisma ORM 7.10.1, Prisma Migrate, PostgreSQL driver adapter (`@prisma/adapter-pg`) |
| Security foundation | Argon2id, class-validator, class-transformer, configurable CORS |
| Data analysis | Python, pandas |
| Testing and delivery | Jest, Supertest, Oxlint, GitHub Actions, GitHub Pages |

## Repository structure

```text
Agile-Software/
├── .github/workflows/        # Backend CI and website deployment
├── frontend/
│   ├── Inseed-website/      # Public iNSEED website
│   └── Agile-software/     # Reserved for the core agile application
├── backend/
│   ├── prisma/
│   │   ├── schema.prisma   # Database models and mappings
│   │   └── migrations/    # Reviewed PostgreSQL migrations
│   ├── src/
│   │   ├── common/         # Shared DTOs and exception filter
│   │   ├── health/         # Health endpoint foundation
│   │   ├── prisma/         # Database service and module
│   │   └── teacher-bootstrap/ # Initial Teacher CLI, service and tests
│   ├── test/               # End-to-end API tests
│   ├── .env.example       # Environment configuration template
│   └── prisma7.config.ts  # Prisma configuration
├── data_engine/            # Python analytics prototype and sample data
├── ai-chatbot/             # Reserved for AI assistance
├── docs/                   # Reserved for project documentation
└── README.md
```

### Database architecture

The baseline schema contains 23 application tables grouped into five functional areas. It provides a common data foundation for the planned features; table availability does not mean the corresponding API or UI has been implemented.

| Area | Tables | Count |
| --- | --- | ---: |
| Identity, access and teams | `users`, `auth_sessions`, `audit_logs`, `teams`, `team_memberships` | 5 |
| Projects and issues | `projects`, `project_change_requests`, `project_issue_counters`, `issues`, `issue_dependencies` | 5 |
| Sprints and reviews | `sprints`, `sprint_issues`, `sprint_completion_snapshots`, `sprint_issue_snapshots`, `issue_reviews` | 5 |
| Releases and objectives | `project_releases`, `objectives`, `key_results`, `roadmap_milestones` | 4 |
| Documents and automation | `project_documents`, `notifications`, `automation_rules`, `automation_executions` | 4 |

The baseline includes **187 columns, 23 primary keys, 41 foreign keys, 21 CHECK constraints, 76 indexes and 2 custom triggers**. Custom migration SQL enforces selected data-integrity rules, partial uniqueness and protection of historical sprint snapshots against updates and deletions. Cross-project consistency, authorization, lifecycle transitions and other business rules require additional backend enforcement.

See the [Prisma schema](backend/prisma/schema.prisma) and [migration history](backend/prisma/migrations/).

## Getting started

### Prerequisites

- Git, Node.js 26 (the version used by CI) and npm.
- Access to an isolated PostgreSQL development database, preferably a dedicated Neon branch.
- Python 3 and pandas for the optional analytics prototype.

Clone the repository and check out the team's development branch:

```bash
git clone https://github.com/Inspiria-InSeed/Agile-Software.git
cd Agile-Software
git switch development
```

### 1. Run the backend

From the repository root, use PowerShell:

```powershell
cd backend
npm ci
Copy-Item .env.example .env
```

On macOS or Linux, use `cp .env.example .env` instead. Only copy the template if you do not already have a local `.env` file.

Edit `.env` to set your authorized **development** `DATABASE_URL` and other applicable settings. The default API port is `3000`; `CORS_ORIGINS` can contain a comma-separated list of allowed browser origins. The template also reserves settings for future authentication, storage and AI features. Never commit actual credentials.

```bash
npx prisma generate --config prisma7.config.ts
npx prisma migrate status --config prisma7.config.ts
```

For a new, isolated database only, apply the existing reviewed migrations if they are pending:

```bash
npx prisma migrate deploy --config prisma7.config.ts
```

Start the development server:

```bash
npm run start:dev
```

| Endpoint | Purpose |
| --- | --- |
| [GET /api](http://localhost:3000/api) | Base API response |
| [GET /api/sample](http://localhost:3000/api/sample?page=1&limit=10&search=alpha) | Sample data with pagination, filtering and DTO validation |
| [GET /api/health](http://localhost:3000/api/health) | Health endpoint foundation |
| [Swagger UI](http://localhost:3000/api/docs) | Interactive API documentation |

**Health-check limitation:** The current health service returns a fixed `up` response and does not execute a database query. Prisma connects at application startup; a real database readiness probe is still needed before relying on `/api/health` for operational monitoring.

### 2. Run the public website

In a separate terminal, from the repository root:

```bash
cd frontend/Inseed-website
npm ci
npm run dev
```

Open the local URL printed by Vite (normally `http://localhost:5173`). Use `npm run build` for a production build or `npm run preview` to preview it. The contact form relies on the configured EmailJS and reCAPTCHA services; use authorized configuration for the relevant environment.

### 3. Try the analytics prototype

From the repository root, using an isolated Python environment:

```bash
python -m pip install pandas
python -m data_engine.sample_data
```

This runs the sample dataset through the analytics functions and prints sprint, workload, priority, overdue-task and comparison results. It does not query the live application database. The database and query modules are currently placeholders, and the sample task statuses must be aligned with the application schema before integration.

### 4. Initial Teacher provisioning (authorized setup only)

With an already migrated, verified database selected, an authorized administrator can run the one-time bootstrap from `backend/`:

```bash
npm run build
npm run bootstrap:teacher
```

The CLI prompts for a name, email, password and confirmation. It stores an Argon2id hash, assigns `TEACHER` and `ACTIVE`, and refuses provisioning if any Teacher already exists. Test this process on an isolated database first. Do not create test administrator accounts in the shared environment or publish their credentials.

## Testing and verification

Run the following commands inside `backend/`:

```bash
npm run lint
npx tsc --noEmit
npm run build
npm test -- --runInBand
npm run test:e2e -- --runInBand
```

To run the focused Teacher bootstrap tests:

```bash
npm test -- --runInBand teacher-bootstrap
```

The test suite covers the API foundation, request validation, error handling, pagination/filtering and initial Teacher protection. The existing API end-to-end suite mocks Prisma; it is not a substitute for a real database integration test.

The team has verified the baseline migration on an isolated database (37 integrity checks passed), applied the reviewed migration to the shared database and confirmed its structural counts. T011 has passed two unit tests, an application build and isolated-database provisioning/duplicate-prevention checks. These are recorded development milestones, not a guarantee of complete production readiness.

## Collaboration and database safety

- Use `development` for the team's current integration work and coordinate changes with the relevant module owners.
- Review changes and check [GitHub Actions](https://github.com/Inspiria-InSeed/Agile-Software/actions) before shared deployment.
- Generate new migrations on isolated development databases; review and commit the Prisma schema and migration SQL together.
- Apply approved migrations to the shared database through a designated process using `prisma migrate deploy`.
- Never use `migrate dev`, `migrate reset` or `db push` on the shared database, and never edit previously applied migration files.
- Keep environment files, credentials, generated clients, dependencies and virtual environments out of commits. Maintain backups before risky database changes.

## Roadmap

| Workstream | Status / next milestone |
| --- | --- |
| Backend and database foundation | Implemented baseline; complete outstanding environment validation, restricted runtime permissions and real readiness checks. |
| Identity and access | T011 verified on isolated database; next planned task is T012 registration, followed by login, session management and role-based authorization. |
| Teams and projects | Team administration, project creation and change approvals. |
| Agile work management | Issues, dependencies, Kanban boards, backlogs, sprints and submission/review workflows. |
| Planning and collaboration | Releases, OKRs, roadmaps, calendars, documents, notifications and basic automation. |
| Reporting and AI | Connect the analytics prototype to authorized application data, deliver reporting and integrate the planned AI assistant. |
| Release hardening | End-to-end acceptance tests, secure deployment, backup/recovery verification and handover documentation. |

## About iNSEED

Developed by students under **iNSEED — Inspiria Knowledge Campus**, with a focus on collaborative learning, practical software development and real-world innovation.

This repository is under active development. No public software license is included in the current repository snapshot.
