import { Body, Controller, HttpStatus, Patch } from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import type { AuthenticatedUser } from '../auth/authenticated-user.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { Roles } from '../auth/roles.decorator.js';
import { ApiErrors } from '../common/errors/api-errors.decorator.js';
import { UserRole } from '../users/user.entity.js';
import { AvailabilityDto } from './dto/availability.dto.js';
import { ProvidersService } from './providers.service.js';

@ApiBearerAuth()
@Controller('providers')
export class ProvidersController {
  constructor(private readonly providers: ProvidersService) {}

  @Patch('me/availability')
  @Roles(UserRole.Provider)
  @ApiErrors(HttpStatus.BAD_REQUEST, HttpStatus.UNAUTHORIZED, HttpStatus.FORBIDDEN)
  async setAvailability(
    @CurrentUser() user: AuthenticatedUser,
    @Body() { availability }: AvailabilityDto,
  ): Promise<AvailabilityDto> {
    await this.providers.setAvailability(user.id, availability);
    return { availability };
  }
}
