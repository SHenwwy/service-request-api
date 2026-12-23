# 3. 404 for requests the caller may not see

Accepted, 2026-12-23

## Context

A 403 for another customer's request confirms that the request exists.

## Decision

| Situation                                                                | Response |
| ------------------------------------------------------------------------ | -------- |
| The caller's role may never use this route                               | 403      |
| The request is missing, or the caller may not see it                     | 404      |
| The caller may see the request, but its status does not allow the action | 409      |

Accept is the exception. A request that exists but is no longer pending returns 409, so a provider who lost a race gets a clear answer. The response does not say who won.

## Alternatives

- **403 for hidden requests** is more explicit, but reveals that they exist.
- **404 for a lost accept** is stricter, but looks like a bug to a provider who saw the request a second ago.

## Consequences

- Reading, completing and cancelling reveal nothing about other users' requests.
- A provider who already knows a request's ID can learn that it exists. IDs are random UUIDs, so they cannot be guessed.
