# 2. PostgreSQL decides every race

Accepted, 2026-12-23

## Context

Two providers may accept the same request at once, one provider may accept two requests at once, and a customer may cancel while a provider accepts. Checking first and saving later leaves a gap between the two steps.

## Decision

- Every status change is one `UPDATE` with the expected status in its `WHERE` clause. Zero updated rows means the caller lost.
- A partial unique index on `provider_id` where the status is `ACCEPTED` limits a provider to one active request. The service translates that violation into a 409 and does not check beforehand.
- Accept first locks the provider's row. Locks are always taken in the order provider, then request.
- Transactions use READ COMMITTED.

## Alternatives

- **Check for an active request before accepting.** This duplicates the index, and would hide a missing index from the tests.
- **SERIALIZABLE transactions** are also correct, but every caller would need retry logic.
- **Redis or in-memory locks** can expire or be lost while the database transaction is still running.
- **A trigger that enforces status changes** would also stop raw SQL. It hides a rule in the database that the conditional updates already apply, so it was left out. The README lists this as a limitation.

## Consequences

- The guarantees hold with any number of API instances.
- A provider who already has an active request causes a unique violation that PostgreSQL logs as an error. This is expected.
