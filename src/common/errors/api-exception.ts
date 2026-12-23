import { HttpException, type HttpStatus } from '@nestjs/common';

/** An expected failure with a stable code that clients can branch on. */
export class ApiException extends HttpException {
  constructor(
    status: HttpStatus,
    readonly code: string,
    message: string,
    readonly details?: string[],
  ) {
    super(message, status);
  }
}
