import { IsEnum } from 'class-validator';
import { ProviderAvailability } from '../provider.entity.js';

/** Both the request and the response of an availability change. */
export class AvailabilityDto {
  @IsEnum(ProviderAvailability)
  availability!: ProviderAvailability;
}
