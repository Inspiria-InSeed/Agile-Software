 # Agile-Software — Backend

## Environment Setup

1. Copy .env.example to .env:
   ```bash
   cp .env.example .env

   ```

## API Conventions

### Base URL

http://localhost:3000/api

### API Versioning

The initial API uses the /api prefix without a version number.
Future breaking changes may introduce versioned routes.

### Swagger Documentation

http://localhost:3000/api/docs

### Request Validation

- Unknown DTO properties are rejected.
- Invalid request parameters return HTTP 400.
- Request parameters are transformed into DTO types.

### Pagination

- page: Default 1, minimum 1.
- limit: Default 10, minimum 1, maximum 100.
- Responses contain data and meta.
- Metadata includes page, limit, total and totalPages.

### Filtering

The sample endpoint supports case-insensitive search.
Search text must not exceed 100 characters.
Filtering is applied before pagination.

### Error Response Format

All standardized error responses contain:

- success
- statusCode
- message
- error
- timestamp
- path

### CORS

Configure approved frontend origins using CORS_ORIGINS
in the backend environment.

Example:

```env
CORS_ORIGINS="http://localhost:5173"
```

Multiple origins can be separated by commas.
Unconfigured origins are not allowed cross-origin browser access.

### Sample Endpoint

GET /api/sample?page=1&limit=10&search=alpha

This endpoint demonstrates pagination, filtering and DTO
validation using temporary sample data without a database.

### Testing

```bash
npm run test
npm run test:e2e
```
### Step 2: Practical Verification (Required by T006)
Run these commands inside `backend/` to verify everything works end-to-end:
```bash
npx prisma validate
npx prisma migrate status
npm run test

## Google Authentication Setup

Student registration uses Google Identity Services.

### Required Environment Variables

| Variable | Description |
| --- | --- |
| GOOGLE_CLIENT_ID | Google OAuth Web Application Client ID |
| GOOGLE_ALLOWED_DOMAIN | Must be inspiria.edu.in |
| GOOGLE_DEV_ALLOWED_EMAIL | Optional personal Gmail for development testing |
| NODE_ENV | Application runtime environment |

Environment variables can be supplied through a local .env
file or the current PowerShell session.

For temporary development testing in PowerShell:

```powershell
$env:NODE_ENV = "development"
$env:GOOGLE_CLIENT_ID = (Read-Host "Enter Google Client ID").Trim()
$env:GOOGLE_ALLOWED_DOMAIN = "inspiria.edu.in"
$env:GOOGLE_DEV_ALLOWED_EMAIL = (Read-Host "Enter development Gmail").Trim().ToLower()
```

Never commit actual credentials or personal development
configuration to the repository.

### Google Account Eligibility

- Production registration requires a verified institutional
  Google account belonging to inspiria.edu.in.
- Both the email domain and Google Workspace hosted domain
  must match the permitted institutional domain.
- An explicitly configured personal Gmail account may be
  permitted only when NODE_ENV is development.
- Personal Gmail registration is disabled in production.
- Student registration does not require passwords or OTPs.
- Teacher accounts are provisioned separately.

## Authentication API

### T012 - Student Registration

Endpoint:

POST /api/auth/register

Authentication: Public endpoint requiring a valid Google ID token.

#### Request Body

```json
{
  "idToken": "<google-id-token>"
}
```

The frontend must obtain the Google ID token using Google
Identity Services and send it to the backend.

The backend verifies the token signature, audience, expiry,
verified email and permitted account domain.

Client-supplied names, emails, roles, passwords and account
statuses are not accepted.

#### Successful Response

HTTP 201 Created

```json
{
  "id": "<user-uuid>",
  "email": "student@inspiria.edu.in",
  "name": "Student Name",
  "globalRole": "STUDENT",
  "status": "ACTIVE",
  "createdAt": "<ISO-8601-timestamp>"
}
```

#### Response Codes

| Code | Description |
| --- | --- |
| 201 | Student account created successfully |
| 400 | Invalid request body or token format |
| 401 | Invalid, expired or unverifiable Google identity |
| 403 | Google account is not authorized |
| 409 | Email or Google identity already exists |

#### Registration Rules

- Student role is assigned exclusively by the backend.
- Successfully registered students receive ACTIVE status.
- Email addresses are normalized and stored uniquely.
- Google account subjects are stored uniquely.
- Student password hashes remain NULL.
- Existing accounts are not automatically linked.
- Duplicate registrations are rejected.
- Password hashes, Google subjects and ID tokens are not
  included in API responses.
- Registration does not issue access or refresh tokens.
  Login and session issuance belong to T013.

#### Database Requirements

Apply the approved Prisma migrations in their original order.

The users table supports:
- Nullable password_hash.
- Nullable and unique google_subject.
- Unique normalized email addresses.

The previous OTP registration verification table has been
removed through a guarded migration.

Existing Teacher accounts retain password-based credentials.

#### Verification Results

- Valid Google registration: Passed.
- Malformed token rejection: Passed.
- Forged token rejection: Passed.
- Missing required fields rejection: Passed.
- Unauthorized role assignment rejection: Passed.
- Duplicate registration rejection: Passed.
- Database record verification: Passed.
- Full backend unit tests: 36/36 passed.
- TypeScript compilation: Passed.
- Lint checks: Zero errors and zero warnings.
