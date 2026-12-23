import { Param, ParseUUIDPipe } from '@nestjs/common';
import { validationFailed } from '../common/errors/validation.pipe.js';

/** The :id of a service request, rejected with the usual validation error unless it is a UUID. */
export const ServiceRequestIdParam = () =>
  Param(
    'id',
    new ParseUUIDPipe({ exceptionFactory: () => validationFailed(['id must be a UUID']) }),
  );
