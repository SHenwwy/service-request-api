import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type { Response } from 'express';
import type { RequestWithId } from '../request-id/request-id.middleware.js';
import { ApiException } from './api-exception.js';
import type { ErrorResponseDto } from './error-response.dto.js';

type Failure = Pick<ErrorResponseDto, 'statusCode' | 'code' | 'message' | 'details'>;

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const request = http.getRequest<RequestWithId>();
    const failure = describe(exception);

    if (failure.statusCode >= 500) {
      this.logger.error({ err: exception, requestId: request.id }, 'Request failed');
    }

    const body: ErrorResponseDto = {
      ...failure,
      // Without the query string, which may hold values that do not belong in an error report.
      path: request.path,
      timestamp: new Date().toISOString(),
      requestId: request.id,
    };
    http.getResponse<Response>().status(failure.statusCode).json(body);
  }
}

function describe(exception: unknown): Failure {
  if (exception instanceof ApiException) {
    const { code, message, details } = exception;
    return { statusCode: exception.getStatus(), code, message, details };
  }
  // Our own 404s are ApiExceptions, so this one is Nest's, whose message echoes the query string.
  if (exception instanceof NotFoundException) {
    return fromStatus(HttpStatus.NOT_FOUND, 'Route not found');
  }
  if (exception instanceof HttpException) {
    return fromStatus(exception.getStatus(), exception.message);
  }
  // The body parser runs before Nest and throws its own error type.
  if (isPayloadTooLarge(exception)) {
    return fromStatus(HttpStatus.PAYLOAD_TOO_LARGE, 'Request body is too large');
  }
  return fromStatus(HttpStatus.INTERNAL_SERVER_ERROR, 'An unexpected error occurred');
}

function fromStatus(statusCode: number, message: string): Failure {
  return { statusCode, code: HttpStatus[statusCode] ?? 'HTTP_ERROR', message };
}

function isPayloadTooLarge(exception: unknown): boolean {
  return exception instanceof Error && 'type' in exception && exception.type === 'entity.too.large';
}
