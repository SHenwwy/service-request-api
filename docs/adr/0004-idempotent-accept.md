# 4. A repeated accept returns 200

Accepted, 2026-12-23

## Context

A provider's app may lose the connection after the server has saved the accept. The app then sends it again without knowing that the first one worked.

## Decision

If the request is still accepted by the same provider, accept returns it unchanged with 200. This also applies when the provider has become unavailable since. Repeating a complete or a cancel returns 409.

## Alternatives

- **409 on every repeat** is simpler, but tells the provider they failed when they hold the job.
- **An idempotency key header** covers every endpoint, but needs storage and expiry. The request ID and the provider already identify an accept.

## Consequences

- Clients can retry an accept safely.
- The provider lock is needed for this. Without it, two copies can both read "pending", and the slower one would get 409.
