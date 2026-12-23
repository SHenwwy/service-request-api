import { DatabaseError } from 'pg';
import { QueryFailedError } from 'typeorm';

/** Matches by constraint name, so an unrelated database error is never mistaken for this one. */
export function violatesConstraint(error: unknown, constraint: string): boolean {
  return (
    error instanceof QueryFailedError &&
    error.driverError instanceof DatabaseError &&
    error.driverError.constraint === constraint
  );
}
