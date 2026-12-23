# Service Request API

A NestJS and PostgreSQL API where customers create service requests and available providers accept and complete them. A request is never assigned to two providers, and a provider never holds two active requests, even when calls arrive at the same moment.

- [Quick start](#quick-start)
- [Try the API](#try-the-api)
- [Run the tests](#run-the-tests)
- [How duplicate assignments are prevented](#how-duplicate-assignments-are-prevented)
- [Design](#design)
- [Assumptions and limitations](#assumptions-and-limitations)
- [Use of AI tools](#use-of-ai-tools)

## Quick start

You need Docker with Compose. From the cloned folder:

```bash
docker compose up --build
```

This starts PostgreSQL, applies the migrations, adds the test accounts and starts the API. Open <http://localhost:3000/docs>.

If a port is taken, set `PORT` (default 3000) or `DB_PORT` (default 5433) first.

### Run the API without Docker

You need Node.js 22.13 or later (24.11 or later on the 24 line) and PostgreSQL. To use Docker for the database only, run `docker compose up -d --wait db`. For your own PostgreSQL, create an empty database and change `DATABASE_URL` in `.env`.

```bash
npm ci
cp .env.example .env
npm run db:setup
npm start
```

In the Windows Command Prompt, use `copy` instead of `cp`. `db:setup` builds the project, runs the migrations and seeds the accounts. It is safe to run again.

### Environment variables

The application checks these at startup and stops with a clear message if one is wrong.

| Variable                      | Default                                          | Purpose                                                            |
| ----------------------------- | ------------------------------------------------ | ------------------------------------------------------------------ |
| `DATABASE_URL`                | required                                         | PostgreSQL connection string                                       |
| `JWT_SECRET`                  | required                                         | At least 32 characters. The example value is refused in production |
| `NODE_ENV`                    | `development` (`production` in the Docker image) | `production` turns off Swagger and seeding                         |
| `PORT`                        | `3000`                                           | HTTP port                                                          |
| `DB_POOL_MAX`                 | `10`                                             | Maximum database connections                                       |
| `JWT_TTL_SECONDS`             | `900`                                            | Access token lifetime                                              |
| `LOGIN_RATE_LIMIT_PER_MINUTE` | `10`                                             | Login attempts per client address                                  |
| `LOG_LEVEL`                   | `info`                                           | `debug`, `info`, `warn`, `error` or `silent`                       |

### Test accounts

For local use only. The seed refuses to run in production. The password for every account is `Password123!`.

| Email                                            | Role             | Starts as                |
| ------------------------------------------------ | ---------------- | ------------------------ |
| `customer1@example.com`, `customer2@example.com` | Customer         | One pending request each |
| `provider1@example.com`, `provider2@example.com` | Service provider | Available                |
| `provider3@example.com`                          | Service provider | Unavailable              |

## Try the API

- **Swagger:** open <http://localhost:3000/docs>, call `POST /auth/login`, then paste the token into **Authorize**.
- **Request file:** [`api.http`](api.http) covers the full flow and the main failures. Run it from top to bottom with the REST Client extension for VS Code.

| Method | Path                               | Who               | Success |
| ------ | ---------------------------------- | ----------------- | ------- |
| POST   | `/auth/login`                      | Anyone            | 200     |
| PATCH  | `/providers/me/availability`       | Provider          | 200     |
| POST   | `/requests`                        | Customer          | 201     |
| GET    | `/requests?status=&limit=&offset=` | Both              | 200     |
| GET    | `/requests/:id`                    | Both              | 200     |
| POST   | `/requests/:id/accept`             | Provider          | 200     |
| POST   | `/requests/:id/complete`           | Assigned provider | 200     |
| POST   | `/requests/:id/cancel`             | Owning customer   | 200     |
| GET    | `/health`                          | Anyone            | 200     |

`GET /requests/:id` and `GET /health` are additions to the required endpoints.

Every error has the same shape:

```json
{
  "statusCode": 409,
  "code": "REQUEST_NOT_PENDING",
  "message": "This request is no longer available",
  "path": "/requests/30000000-0000-4000-8000-000000000001/accept",
  "timestamp": "2026-12-23T10:00:00.000Z",
  "requestId": "5f0c1c1e-6a53-4d0e-9d0a-0f6f3c1b7f55"
}
```

## Run the tests

The integration tests use a real PostgreSQL server and never mock it.

```bash
docker compose up -d --wait db
npm ci
npm test
```

| Command                    | Runs                        |
| -------------------------- | --------------------------- |
| `npm test`                 | Everything                  |
| `npm run test:concurrency` | The concurrency suite alone |
| `npm run test:unit`        | Tests that need no database |
| `npm run test:cov`         | Everything, with coverage   |

The tests create their own database, `service_requests_test`. To use another server, set `TEST_DATABASE_URL`. The tests refuse any database whose name does not end in `_test`, because they empty its tables.

## How duplicate assignments are prevented

PostgreSQL makes every decision that matters, so the guarantees hold with any number of API instances. Accepting is one short transaction in [`service-requests.service.ts`](src/service-requests/service-requests.service.ts).

| Layer                                                                      | Prevents                                                                                                                                   |
| -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| **Conditional update:** `UPDATE ... WHERE id = :id AND status = 'PENDING'` | Two providers taking one request                                                                                                           |
| **Partial unique index** on `provider_id` where the status is `ACCEPTED`   | One provider holding two active requests, even through raw SQL                                                                             |
| **Row lock on the provider**, taken first                                  | A provider's own parallel calls overlapping. Retries stay idempotent, and an accept cannot miss an availability change that is being saved |
| **Check constraint** tying status to provider                              | An accepted request without a provider, or a pending one with a provider                                                                   |

When two providers race, the second update waits for the first. PostgreSQL then checks the `WHERE` clause again on the new version of the row, finds that it is no longer pending, and updates nothing.

```mermaid
sequenceDiagram
    participant A as Provider A
    participant DB as PostgreSQL
    participant B as Provider B
    A->>DB: BEGIN, lock provider row A
    B->>DB: BEGIN, lock provider row B
    A->>DB: UPDATE request WHERE status = PENDING
    DB-->>A: 1 row updated, row locked
    B->>DB: UPDATE request WHERE status = PENDING
    Note over B,DB: B waits for A's row lock
    A->>DB: COMMIT
    DB-->>A: Committed, the API answers 200
    Note over B,DB: WHERE is checked again: status is ACCEPTED
    DB-->>B: 0 rows updated
    B->>DB: ROLLBACK, the API answers 409
```

The [concurrency suite](test/integration/concurrency.spec.ts) tests this in two ways: many parallel HTTP calls over many rounds, and exact interleavings forced with held locks, which do not depend on timing. To confirm that the tests can fail, the status condition, the unique index and the provider lock were each removed in turn. Each removal made tests fail.

## Design

### Schema

| Table              | Contents                                                                              |
| ------------------ | ------------------------------------------------------------------------------------- |
| `users`            | Email (unique, ignoring case), password hash, role                                    |
| `providers`        | One row per provider: `user_id` and availability                                      |
| `service_requests` | Customer, provider (empty until accepted), status, pickup and destination, timestamps |

```mermaid
stateDiagram-v2
    [*] --> PENDING
    PENDING --> ACCEPTED: available provider accepts
    PENDING --> CANCELLED: owning customer cancels
    ACCEPTED --> COMPLETED: assigned provider completes
```

### Key decisions

1. [TypeORM with hand-written migrations](docs/adr/0001-typeorm-with-sql-migrations.md)
2. [PostgreSQL decides every race](docs/adr/0002-postgresql-decides-races.md)
3. [404 for requests the caller may not see](docs/adr/0003-404-for-hidden-requests.md)
4. [A repeated accept returns 200](docs/adr/0004-idempotent-accept.md)

The tests use Vitest because NestJS 12 is published as ES modules only, which Jest supports only behind an experimental Node.js flag.

Of the optional enhancements, this project includes Docker with Compose, Swagger and structured logging. Redis, WebSockets and geolocation are left out on purpose. PostgreSQL already provides the locking, and nothing here is slow enough to need a cache. Live updates and matching by distance would add code and failure cases without making assignment any safer.

## Assumptions and limitations

All required features are implemented.

**Assumptions**

- "Active" means Accepted.
- A provider may become unavailable while holding a request. This only blocks new accepts.
- An available provider sees all pending requests, including their coordinates, because they need them to choose.
- An accepted request cannot be cancelled or handed back, because the brief defines no such change.

**Known limitations**

- The database does not enforce the order of status changes. Raw SQL could reopen a completed request. The API cannot, because every status update names the status it starts from.
- The database does not check that `customer_id` belongs to a customer. The API takes it from the token.
- Nothing limits how many requests a customer creates.
- Access tokens cannot be revoked. They expire after 15 minutes.
- The login limit is counted in memory, per process and client address. Behind a proxy, `trust proxy` must be configured first.
- Pages use an offset, so a row can move between pages if requests are created while someone is paging.
- There is no history of who changed what, only the last modified time.

**Next steps at a larger scale**

- Keyset pagination for the pending list, and matching by distance with PostGIS
- A status history table written in the same transaction as each change
- A shared store for the login limit, and refresh tokens that can be revoked
- A timeout for requests that are accepted but never completed

## Use of AI tools

Claude Code, an AI coding assistant, was used throughout this project. It compared the design options, wrote the code, tests and documentation, ran the checks, and reviewed the result.

The requirements, the overall design and the testing rules were given to it in a written specification. Two decisions from that specification shaped the project most:

- **The database has the final say.** A partial unique index guarantees one active request per provider, and Redis or in-memory locks were ruled out.
- **The tests must be shown to fail.** Each safeguard had to be removed once to prove that a test notices.

The assistant's plan was reviewed and approved before any code was written. That review also settled two changes to the original design: Vitest instead of Jest, and no separate check for an active request, because the index already decides.
