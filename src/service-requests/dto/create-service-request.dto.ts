import { Type } from 'class-transformer';
import { IsObject, ValidateNested } from 'class-validator';
import { CoordinatesDto } from './coordinates.dto.js';

export class CreateServiceRequestDto {
  // IsObject, because ValidateNested alone also accepts a list of points.
  @IsObject()
  @ValidateNested()
  @Type(() => CoordinatesDto)
  pickup!: CoordinatesDto;

  @IsObject()
  @ValidateNested()
  @Type(() => CoordinatesDto)
  destination!: CoordinatesDto;
}
