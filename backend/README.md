
# Agile Software — Backend

Backend API for the iNSEED Agile Software platform.

## Technology Stack

- NestJS
- TypeScript
- PostgreSQL
- Prisma ORM
- Argon2id
- Nodemailer
- Swagger / OpenAPI
- Jest and Supertest

## Environment Setup

Install the project dependencies:

```bash
npm ci
```

Create a local environment file from the provided template:

```powershell
Copy-Item .env.example .env
```

Alternatively, configure environment variables directly in the current terminal session.

Never commit actual credentials, database connection strings, SMTP passwords, or cryptographic secrets.

## Database Setup

Validate the Prisma schema:

```bash
npx prisma validate --config prisma7.config.ts
```

Generate the Prisma client:

```bash
npx prisma generate --config prisma7.config.ts
```

Check the database migration status:

```bash
npx prisma migrate status --config prisma7.config.ts
```

Apply approved migrations:

```bash
npx prisma migrate deploy --config prisma7.config.ts
```

Database migrations must be tested in an isolated development database and reviewed before being applied to the shared integration database.

Do not use `prisma migrate dev` or `prisma migrate reset` against shared databases.

## Starting the Application

Development server:

```bash
npm run start:dev
```

Standard startup:

```bash
npm run start
```

Build:

```bash
npm run build
```

## API Conventions

### Base URL

http://localhost:3000/api

### API Versioning

The initial API uses the `/api` prefix without a version number.

Future breaking changes may introduce versioned routes.

### Swagger Documentation

Swagger UI:

http://localhost:3000/api/docs

OpenAPI JSON:

http://localhost:3000/api/docs-json

### Request Validation

- Unknown DTO properties are rejected.
- Invalid request parameters return HTTP 400.
- Request parameters are transformed into DTO types.
- Sensitive fields must not appear in public responses.

### Pagination

- `page`: Default 1, minimum 1.
- `limit`: Default 10, minimum 1, maximum 100.
- Responses contain `data` and `meta`.
- Metadata includes `page`, `limit`, `total`, and `totalPages`.

### Filtering

The sample endpoint supports case-insensitive search.

Search text must not exceed 100 characters.

Filtering is applied before pagination.

### Error Response Format

All standardized API errors contain:

```json
{
  "success": false,
  "statusCode": 400,
  "message": "Invalid request",
  "error": "Bad Request",
  "timestamp": "2026-12-06T10:00:00.000Z",
  "path": "/api/example"
}
```

Validation errors may contain an array of messages.

Unexpected internal errors return a generic HTTP 500 response without exposing internal implementation details.

### CORS

Configure approved frontend origins:

```env
CORS_ORIGINS="http://localhost:5173"
```

Multiple origins can be separated by commas.

CORS controls cross-origin browser access and does not replace authentication or authorization.

### Sample Endpoint

```http
GET /api/sample?page=1&limit=10&search=alpha
```

This endpoint demonstrates pagination, filtering, and DTO validation using temporary sample data.

## Health Check

```http
GET /api/health
```

Successful response:

```json
{
  "status": "ok",
  "checks": {
    "service": "up",
    "database": "up"
  }
}
```

The endpoint returns HTTP 503 when the database is unavailable.

# Authentication

## Student Registration

Student registration uses an institutional email address, a password, and email OTP verification.

The account is created only after successful OTP verification.

Public Google-token registration is not supported.

Teacher accounts are provisioned separately through authorized administrative procedures.

## Registration Availability

Registration is disabled by default.

| Environment | Availability |
| --- | --- |
| Development with explicit activation | Enabled |
| Development without activation | Disabled |
| Test | Disabled in the main application |
| Integration | Disabled |
| Production | Disabled |

Isolated automated tests may import the registration module directly.

Enabling registration outside development causes application startup to fail.

When registration is enabled, the application binds to `127.0.0.1` to restrict access to the local machine.

## Registration Environment Variables

| Variable | Description |
| --- | --- |
| NODE_ENV | Must be development for local activation |
| REGISTRATION_ENABLED | Explicit registration activation flag |
| DATABASE_URL | PostgreSQL connection string |
| SMTP_HOST | SMTP server hostname |
| SMTP_PORT | SMTP port, 465 or 587 |
| SMTP_SECURE | TLS connection configuration |
| SMTP_USER | SMTP authentication username |
| SMTP_PASS | SMTP authentication password |
| SMTP_FROM | Verification email sender |
| REGISTRATION_OTP_SECRET | Private 32-byte key encoded as 64 hexadecimal characters |
| REGISTRATION_RATE_LIMIT_SECRET | Separate private 32-byte key encoded as 64 hexadecimal characters |
| REGISTRATION_IP_REQUESTS_PER_MINUTE | Maximum registration requests per IP per minute |

The current development IP limit is 30 requests per minute.

Cryptographic secrets must be generated securely, stored privately, and remain consistent across application instances.

Rotating the OTP secret invalidates outstanding verification codes.

Rotating the rate-limit secret changes the derived rate-limit identifiers and therefore affects access to existing rate-limit history.

## Development SMTP Setup

Gmail SMTP may be used for local development testing.

Example configuration:

```env
SMTP_HOST="smtp.gmail.com"
SMTP_PORT=465
SMTP_SECURE=true
SMTP_USER="your-email@gmail.com"
SMTP_PASS="your-google-app-password"
SMTP_FROM="iNSEED Agile <your-email@gmail.com>"
```

A Google App Password requires an eligible Google account with the necessary security configuration.

Personal Gmail credentials must not be used as the production email delivery configuration.

SMTP connections use TLS with certificate verification enabled.

## Enable Local Registration

PowerShell:

```powershell
$env:NODE_ENV = "development"
$env:REGISTRATION_ENABLED = "true"
$env:PORT = "3001"
```

Configure the database, SMTP credentials, and registration secrets before starting the backend.

```powershell
npm run start
```

Local registration Swagger documentation:

http://127.0.0.1:3001/api/docs

To disable registration, stop the server, set:

```powershell
$env:REGISTRATION_ENABLED = "false"
```

Then restart the application if required.

# Registration API Reference

## Initiate Registration

```http
POST /api/auth/register
Content-Type: application/json
```

Authentication: Public when registration is enabled.

### Request

```json
{
  "name": "Student Name",
  "email": "student@inspiria.edu.in",
  "password": "ExamplePassword123!",
  "confirmPassword": "ExamplePassword123!"
}
```

### Validation Rules

| Field | Requirements |
| --- | --- |
| name | Non-empty string, maximum 100 characters |
| email | Valid institutional email, maximum 254 characters |
| password | String between 12 and 128 characters |
| confirmPassword | Must exactly match password |

Names are trimmed.

Email addresses are trimmed and converted to lowercase.

Passwords are not trimmed or normalized.

Only email addresses belonging to `inspiria.edu.in` are accepted.

Unknown request properties are rejected.

### Successful Response

HTTP 202 Accepted

```json
{
  "message": "Verification code sent",
  "registrationId": "550e8400-e29b-41d4-a716-446655440000",
  "expiresIn": 600
}
```

`expiresIn` represents the configured OTP lifetime in seconds. Expiry begins at the recorded issuance time.

A permanent user account is not created at this stage.

### Response Codes

| Code | Description |
| --- | --- |
| 202 | Verification challenge created and email accepted for delivery |
| 400 | Invalid registration details |
| 404 | Registration is disabled |
| 409 | Account or active registration already exists |
| 429 | IP rate limit, email cooldown, or send limit exceeded |
| 503 | Verification email could not be sent or request origin could not be validated |

## Verify Registration

```http
POST /api/auth/register/verify
Content-Type: application/json
```

### Request

```json
{
  "registrationId": "550e8400-e29b-41d4-a716-446655440000",
  "otp": "012345"
}
```

The registration ID must be a valid UUID.

The OTP must be a string containing exactly six numeric digits.

Leading zeroes are supported.

### Successful Response

HTTP 201 Created

```json
{
  "id": "550e8400-e29b-41d4-a716-446655440001",
  "name": "Student Name",
  "email": "student@inspiria.edu.in",
  "globalRole": "STUDENT",
  "status": "ACTIVE",
  "createdAt": "2026-12-06T10:00:00.000Z"
}
```

Successful verification creates the student account and consumes the verification challenge within one database transaction.

### Response Codes

| Code | Description |
| --- | --- |
| 201 | Student account created successfully |
| 400 | Invalid, expired, exhausted, or nonexistent challenge |
| 404 | Registration is disabled |
| 409 | An account already exists for the email |
| 429 | IP rate limit exceeded |
| 503 | Request origin could not be validated |

## Resend Verification Code

```http
POST /api/auth/register/resend
Content-Type: application/json
```

### Request

```json
{
  "registrationId": "550e8400-e29b-41d4-a716-446655440000"
}
```

### Successful Response

HTTP 202 Accepted

```json
{
  "message": "Verification code sent",
  "registrationId": "550e8400-e29b-41d4-a716-446655440000",
  "expiresIn": 600
}
```

The registration ID remains unchanged.

A new OTP replaces the previous OTP and receives a new expiry time.

Previously issued OTPs for the same challenge are not reused.

Resending does not reset failed verification attempts.

### Response Codes

| Code | Description |
| --- | --- |
| 202 | New verification code accepted for delivery |
| 400 | Invalid or exhausted registration challenge |
| 404 | Registration is disabled |
| 409 | An account already exists |
| 429 | Cooldown, email send limit, or IP rate limit exceeded |
| 503 | Verification email could not be sent or request origin could not be validated |

# Registration Security

## Password Security

- Passwords are hashed using Argon2id.
- Plaintext passwords are never stored in the database.
- Password confirmation is validated before registration.
- Password hashes are excluded from public responses.

## OTP Security

- OTPs are generated using cryptographically secure randomness.
- OTPs contain exactly six digits.
- OTPs are stored as keyed HMAC-SHA256 hashes.
- OTP hashes are bound to their registration challenge.
- Hash comparisons use timing-safe comparison.
- OTP validity is 10 minutes.
- Expiry checks use the PostgreSQL clock.
- A challenge permits a maximum of five incorrect attempts.
- Successful verification consumes the challenge.
- Consumed OTPs cannot be replayed.
- Resend invalidates previous codes without resetting failed attempts.

## Rate Limiting

Registration initiation, verification, and resend are protected by an IP-based rate-limit guard.

Additional email-specific controls include:

- Minimum 60-second interval between verification email sends.
- Maximum five send reservations per email within a rolling hour.
- Persistent rate-limit history across registration restarts.
- Rate-limit reservations are retained when SMTP delivery fails.
- Email and IP identifiers are stored as keyed hashes.

The current IP guard uses the direct socket address.

Untrusted forwarded headers do not override the socket address.

Production reverse-proxy configuration requires a separate security review.

## Concurrency and Transaction Safety

PostgreSQL transaction locks protect registration challenges and rate-limit records from conflicting concurrent operations.

The implementation prevents:

- Concurrent duplicate registrations.
- Duplicate account creation.
- Concurrent resend bypass.
- OTP consumption without successful account creation.

If the account-creation transaction fails, the account insertion and OTP consumption are rolled back together.

## SMTP Failure Handling

Verification challenges and send reservations are committed before attempting email delivery.

If SMTP delivery fails, the challenge and rate-limit history are preserved because the final delivery outcome may be uncertain.

The API returns HTTP 503.

If an initiation request fails without returning a registration ID, the client must wait until the active challenge expires before starting registration again.

Existing send limits continue to apply.

## Account Rules

- Registration creates STUDENT accounts only.
- Successful OTP verification creates an ACTIVE account.
- Clients cannot choose account roles or statuses.
- Duplicate normalized email addresses are rejected.
- Teacher accounts are provisioned separately.
- Registration does not issue access or refresh tokens.
- Login, session creation, and Google account linking are separate authentication operations.

# Google Authentication

The Google identity verification service is retained for future authentication integration.

Public registration using Google ID tokens has been removed.

Manual institutional email registration must be completed before using future Google login functionality.

Google login and account linking are not implemented as part of the registration API.

## Google Configuration

| Variable | Description |
| --- | --- |
| GOOGLE_CLIENT_ID | Google OAuth Web Application Client ID |
| GOOGLE_ALLOWED_DOMAIN | Permitted institutional Google domain |
| GOOGLE_DEV_ALLOWED_EMAIL | Optional explicitly permitted development Gmail address |
| NODE_ENV | Application runtime environment |

The identity verification service checks Google token validity, verified email, and the permitted account domain.

Existing accounts must not be automatically linked solely by matching email addresses.

# Registration Database Models

## users

Stores permanent user accounts.

Relevant fields include:

- Unique user ID
- Unique normalized email
- Name
- Password hash
- Optional unique Google subject
- Global role
- Account status
- Creation and update timestamps

## registration_verifications

Stores temporary registration challenges.

Relevant fields include:

- Registration ID
- Normalized email
- Name
- Password hash
- Current OTP hash
- Previously used OTP hashes
- Expiry timestamp
- Failed verification attempts
- Email send count
- Send-window timestamp
- Last-send timestamp

## registration_rate_events

Stores durable rate-limit events.

Relevant fields include:

- Event ID
- Hashed rate-limit identifier
- Event timestamp

Expired events are removed for the corresponding rate-limit identifier during rate-limit processing.

A global expired-record cleanup and retention policy remains to be finalized.

# Testing

## TypeScript

```bash
npx tsc --noEmit
```

## Unit and Mocked API Tests

```bash
npm test -- --runInBand
```

## Standard End-to-End Tests

```bash
npm run test:e2e -- --runInBand
```

## Lint

```bash
npm run lint
```

## Build

```bash
npm run build
```

## PostgreSQL Registration Integration Tests

The real database integration suite is opt-in.

Use only the designated isolated registration test database. The test suite checks the permitted database hostname before execution.

The integration suite creates temporary registration records and test accounts and removes its own test data.

Do not run it against production or the shared integration database.

Enable the suite:

```powershell
$env:RUN_REGISTRATION_DB_TESTS = "1"
```

Execute:

```powershell
npm run test:e2e -- --runInBand registration-db.e2e-spec.ts
```

Disable the suite after execution, including after failures:

```powershell
Remove-Item Env:RUN_REGISTRATION_DB_TESTS -ErrorAction SilentlyContinue
```

## Verification Results

Development validation completed on December 6, 2026:

| Check | Result |
| --- | --- |
| Unit and mocked API tests | 257 passed across 17 suites |
| Standard end-to-end tests | 8 passed |
| PostgreSQL integration tests | 15 passed across separate runs |
| TypeScript | Passed |
| Lint | Zero warnings and errors |
| Build | Passed |
| Live SMTP registration | Passed |
| OTP replay protection | Passed |
| Transaction rollback | Passed |
| Registration activation configuration | Passed |
| Localhost-only runtime binding | Passed |
| Registration Swagger endpoints | Passed |
| Runtime request validation | Passed |

The live SMTP flow was verified before the subsequent database-clock correction. The corrected verification logic was validated through automated database tests.

One database integration test initially returned an unexpected HTTP 500 during registration initiation and passed on retry. Its underlying cause remains unconfirmed.

# Production Readiness

Registration is currently approved for local development testing only.

The following items require completion before production activation:

- Approved production SMTP provider and sender identity.
- Secure production secret management.
- Trusted reverse-proxy and client-IP configuration.
- Production rate-limit policy.
- Global retention and expired-record cleanup policy.
- Investigation of intermittent database request failures.
- Reviewed database migrations and deployment procedures.
- Pull request review and successful CI checks.

Do not expose the development registration service publicly.
