import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import type { AuthenticatedUser } from '../auth/authenticated-user.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { Roles } from '../auth/roles.decorator.js';
import { UserRole } from '../users/user.entity.js';
import { CreateServiceRequestDto } from './dto/create-service-request.dto.js';
import { ListServiceRequestsQuery } from './dto/list-service-requests.query.js';
import { ServiceRequestDto, ServiceRequestPageDto } from './dto/service-request.dto.js';
import { RequestIdParam } from './request-id.param.js';
import { ServiceRequestsService } from './service-requests.service.js';

@Controller('requests')
export class ServiceRequestsController {
  constructor(private readonly requests: ServiceRequestsService) {}

  @Post()
  @Roles(UserRole.Customer)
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
  async findOne(
    @CurrentUser() user: AuthenticatedUser,
    @RequestIdParam() id: string,
  ): Promise<ServiceRequestDto> {
    return ServiceRequestDto.from(await this.requests.findVisible(user, id));
  }
}
