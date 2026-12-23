import { Body, Controller, Get, HttpCode, HttpStatus, Post, Query } from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import type { AuthenticatedUser } from '../auth/authenticated-user.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { Roles } from '../auth/roles.decorator.js';
import { ApiErrors } from '../common/errors/api-errors.decorator.js';
import { UserRole } from '../users/user.entity.js';
import { CreateServiceRequestDto } from './dto/create-service-request.dto.js';
import { ListServiceRequestsQuery } from './dto/list-service-requests.query.js';
import { ServiceRequestDto, ServiceRequestPageDto } from './dto/service-request.dto.js';
import { ServiceRequestIdParam } from './service-request-id.param.js';
import { ServiceRequestsService } from './service-requests.service.js';

@ApiBearerAuth()
@ApiErrors(HttpStatus.BAD_REQUEST, HttpStatus.UNAUTHORIZED)
@Controller('requests')
export class ServiceRequestsController {
  constructor(private readonly requests: ServiceRequestsService) {}

  @Post()
  @Roles(UserRole.Customer)
  @ApiErrors(HttpStatus.FORBIDDEN)
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: CreateServiceRequestDto,
  ): Promise<ServiceRequestDto> {
    return ServiceRequestDto.from(await this.requests.create(user.id, body));
  }

  @Get()
  async list(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListServiceRequestsQuery,
  ): Promise<ServiceRequestPageDto> {
    const [requests, total] = await this.requests.list(user, query);
    return {
      data: requests.map((request) => ServiceRequestDto.from(request)),
      total,
      limit: query.limit,
      offset: query.offset,
    };
  }

  @Get(':id')
  @ApiErrors(HttpStatus.NOT_FOUND)
  async findOne(
    @CurrentUser() user: AuthenticatedUser,
    @ServiceRequestIdParam() id: string,
  ): Promise<ServiceRequestDto> {
    return ServiceRequestDto.from(await this.requests.findVisible(user, id));
  }

  @Post(':id/accept')
  @Roles(UserRole.Provider)
  @HttpCode(HttpStatus.OK)
  @ApiErrors(HttpStatus.FORBIDDEN, HttpStatus.NOT_FOUND, HttpStatus.CONFLICT)
  async accept(
    @CurrentUser() user: AuthenticatedUser,
    @ServiceRequestIdParam() id: string,
  ): Promise<ServiceRequestDto> {
    return ServiceRequestDto.from(await this.requests.accept(user.id, id));
  }

  @Post(':id/complete')
  @Roles(UserRole.Provider)
  @HttpCode(HttpStatus.OK)
  @ApiErrors(HttpStatus.FORBIDDEN, HttpStatus.NOT_FOUND, HttpStatus.CONFLICT)
  async complete(
    @CurrentUser() user: AuthenticatedUser,
    @ServiceRequestIdParam() id: string,
  ): Promise<ServiceRequestDto> {
    return ServiceRequestDto.from(await this.requests.complete(user, id));
  }

  @Post(':id/cancel')
  @Roles(UserRole.Customer)
  @HttpCode(HttpStatus.OK)
  @ApiErrors(HttpStatus.FORBIDDEN, HttpStatus.NOT_FOUND, HttpStatus.CONFLICT)
  async cancel(
    @CurrentUser() user: AuthenticatedUser,
    @ServiceRequestIdParam() id: string,
  ): Promise<ServiceRequestDto> {
    return ServiceRequestDto.from(await this.requests.cancel(user, id));
  }
}
