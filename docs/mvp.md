# Sprint 1 — integrated teacher MVP

This patch is based on the supplied development archive (commit
`af0cb8f9fa74694dbb35c93e4ef6efc8c79d1a57`). It connects the existing Sprint 1
backend to the agreed teacher workspace designs. No new database migration is
required by this patch. Apply any existing pending migrations before the demo.
The data analysis engine and Sprint 2 task/sprint mutation workflows are unchanged.

## Local setup

1. Keep your existing private `backend/.env`. Do not overwrite it from the
   example: it contains your actual Neon, SMTP, token and Supabase Storage
   configuration. Set `NODE_ENV=development`, `LOGIN_ENABLED=true`,
   `REGISTRATION_ENABLED=true`, `PUBLIC_DEMO_ENABLED=false`,
   `CORS_ORIGINS=http://localhost:5173`. Keep your existing backend port
   (the frontend defaults to 3001).
2. If the backend uses port 3000 or another port, copy the frontend
   `.env.example` to `frontend/Agile-software/.env.local` and change
   `AGILE_API_PROXY_TARGET` to the actual backend URL. The local file is ignored.
   Use the frontend at `http://localhost:5173` (not a LAN address).
3. From `backend`, run:
   ```powershell
   npm ci
   npx prisma validate --config prisma7.config.ts
   npx prisma migrate status --config prisma7.config.ts
   npx prisma migrate deploy --config prisma7.config.ts
   npm run build
   npm run start:dev
   ```
   Confirm that the chosen database is the development/demo database before
   deploying migrations. Do not reset or delete data.
4. In a second terminal, from `frontend/Agile-software`, run:
   ```powershell
   npm ci
   npm run dev
   ```
5. Optional Google login: set the public `VITE_GOOGLE_CLIENT_ID` in the
   frontend environment to the same OAuth client ID as `GOOGLE_CLIENT_ID`
   on the backend. Configure the actual frontend origin in the Google OAuth
   client. Registration still uses institutional email and OTP. Sign in with
   password first and link Google from the account/profile UI. The Google
   button is omitted when the ID is not configured. Do not put private keys
   or a Google client secret in the frontend.

## Teacher acceptance checklist

- Register a student with an institutional email, verify the real OTP, then
  sign in; confirm they see only their accessible projects and cannot access the
  teacher routes, including by entering a URL directly.
- Sign in as a teacher. The dashboard counts and project/team list must reflect
  the database, not sample data.
- Create a Scrum project with unique project key and optional description. It
  starts unassigned. Open its details; view zero counts and the empty sprint
  state before any tasks/sprints exist.
- Add a story; open the full story and confirm it survives a browser reload.
- Create an independent team and assign it to a free project, or create and
  assign a team atomically from the project. A team cannot be assigned to two
  active projects. A project cannot receive another team once assigned.
- Select registered active students, appoint an active Team Leader, add and
  remove members. Students already in a team are excluded from selection;
  the database enforces the one-team rule. Remove a student from their team
  before promoting to teacher; replace/remove a leader before suspending them.
- Read tasks (if any exist) and their details; tasks and sprints are not edited
  in the Sprint 1 teacher UI.
- Upload and download a real document using the configured private Supabase
  bucket. Formats PDF, DOCX, XLSX, PPTX, TXT; at most five per request and 10 MiB
  each. Verify that another project team cannot download an unauthorized file.
- Open Teams and Settings. Search/filter accounts, create account, change
  status/role and verify permissions. Use a private initial password.
- Refresh the browser, verify cookie-backed session restoration, sign out,
  and confirm a protected route redirects to sign-in.

## Automated checks

Backend: `npx tsc --noEmit`, `npm test -- --runInBand`,
`npm run lint`, `npm run build`, `npm run test:e2e -- --runInBand`.
Frontend: `npm run lint`, `npm test`, `npm run build`.
Live integration tests need their separate test database configuration; never
point `TEST_DATABASE_URL` or `INTEGRATION_DATABASE_URL` at production data.

## Hosted demo (optional, not deployed by the patch)

Build the frontend and serve its `dist` directory behind HTTPS, with SPA
fallback for frontend paths. Forward `/api/*` to the Nest server on a private
network, preserving the path. The browser must see a single HTTPS origin for
both frontend and API so Strict, Secure, HttpOnly refresh cookies function.
A Vercel frontend alone does not run a persistent Nest server; use a separately
hosted backend and a same-origin reverse proxy. A host that permits the
approved maximum multipart body (50 MiB plus overhead) is required if all
five documents are uploaded at once.

On the backend explicitly set:

```dotenv
NODE_ENV=production
PUBLIC_DEMO_ENABLED=true
LOGIN_ENABLED=true
REGISTRATION_ENABLED=true
CORS_ORIGINS=https://your-actual-demo-domain.example
TRUSTED_PROXY_IPS=
```

Only specify exact trusted reverse-proxy IP addresses when necessary; ensure
the service cannot be reached directly and the edge overwrites untrusted
forwarding headers. Keep OTP/SMTP, JWT, database and object storage
credentials private. Do not enable public bucket access. Swagger is disabled
in hosted demo mode. Set the actual Google OAuth origin if Google login is
enabled. Test real login, refresh, logout, OTP and document upload/download
on the actual HTTPS domain before sharing it with teachers and students.

This is a demo-focused configuration, not a production security certification.
