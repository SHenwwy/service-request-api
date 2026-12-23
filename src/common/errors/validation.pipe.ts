import { HttpStatus, ValidationPipe } from '@nestjs/common';
import type { ValidationError } from 'class-validator';
import { ApiException } from './api-exception.js';

export function createValidationPipe(): ValidationPipe {
  return new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    exceptionFactory: (errors) => validationFailed(errors.flatMap((error) => messages(error))),
  });
}

export function validationFailed(details: string[]): ApiException {
  return new ApiException(
    HttpStatus.BAD_REQUEST,
    'VALIDATION_FAILED',
    'The request is not valid',
    details,
  );
}

/** Nested objects report their path, for example "pickup.latitude must be a number". */
function messages(error: ValidationError, parent = ''): string[] {
  const own = Object.values(error.constraints ?? {}).map((message) => parent + message);
  const nested = (error.children ?? []).flatMap((child) =>
    messages(child, `${parent}${error.property}.`),
  );
  return [...own, ...nested];
}
