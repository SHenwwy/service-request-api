# 1. TypeORM with hand-written migrations

Accepted, 2026-12-23

## Context

The guarantees in this project depend on PostgreSQL features: a partial unique index, check constraints and row locks. The data layer has to make them easy to write and easy to review.

## Decision

Use TypeORM with `synchronize: false`. Migrations are plain SQL, every constraint has a name, and every migration can be reverted.

## Alternatives

- **Prisma** has better generated types. Row locks need raw queries, so the most important code would sit outside the tool.
- **Plain `pg`** gives full control, but needs hand-written mapping and a separate migration tool.

## Consequences

- A reviewer can read the exact schema in two files.
- The service can recognise a violated constraint by its name.
- Entities and migrations are kept in step by hand. The integration tests run on the migrated schema, so a missing column fails them.
