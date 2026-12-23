import { RequestStatus } from './service-request.entity.js';

/**
 * Every status change that exists. Services use `from` in the WHERE clause of the UPDATE, so
 * PostgreSQL checks the rule and applies the change in one atomic step.
 */
export const TRANSITIONS = {
  accept: { from: RequestStatus.Pending, to: RequestStatus.Accepted },
  complete: { from: RequestStatus.Accepted, to: RequestStatus.Completed },
  cancel: { from: RequestStatus.Pending, to: RequestStatus.Cancelled },
} as const;
