import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC = 'isPublic';

/** Opts a route out of authentication. Without it, every route needs a valid token. */
export const Public = () => SetMetadata(IS_PUBLIC, true);
