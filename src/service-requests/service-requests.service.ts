import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { Repository, SelectQueryBuilder } from 'typeorm';
import type { AuthenticatedUser } from '../auth/authenticated-user.js';
import { ApiException } from '../common/errors/api-exception.js';
import { UserRole } from '../users/user.entity.js';
import type { CreateServiceRequestDto } from './dto/create-service-request.dto.js';
import type { ListServiceRequestsQuery } from './dto/list-service-requests.query.js';
import { RequestStatus, ServiceRequest } from './service-request.entity.js';

@Injectable()
export class ServiceRequestsService {
  constructor(
    @InjectRepository(ServiceRequest) private readonly requests: Repository<ServiceRequest>,
  ) {}

  create(
    customerId: string,
    { pickup, destination }: CreateServiceRequestDto,
  ): Promise<ServiceRequest> {
    return this.requests.save(
      this.requests.create({
        customerId,
        providerId: null,
        status: RequestStatus.Pending,
        pickupLatitude: pickup.latitude,
        pickupLongitude: pickup.longitude,
        destinationLatitude: destination.latitude,
        destinationLongitude: destination.longitude,
      }),
    );
  }

  list(
    user: AuthenticatedUser,
    { status, limit, offset }: ListServiceRequestsQuery,
  ): Promise<[ServiceRequest[], number]> {
    const query = this.visibleTo(user);
    if (status) query.andWhere('request.status = :status', { status });
    return (
      query
        .orderBy('request.createdAt', 'DESC')
        // Breaks ties between equal timestamps, so pages never overlap.
        .addOrderBy('request.id', 'DESC')
        .take(limit)
        .skip(offset)
        .getManyAndCount()
    );
  }

  async findVisible(user: AuthenticatedUser, id: string): Promise<ServiceRequest> {
    const request = await this.visibleTo(user).andWhere('request.id = :id', { id }).getOne();
    if (!request) throw requestNotFound();
    return request;
  }

  /** The only place that decides who may see a request. Every read goes through it. */
  private visibleTo({ id: userId, role }: AuthenticatedUser): SelectQueryBuilder<ServiceRequest> {
    const query = this.requests.createQueryBuilder('request');
    switch (role) {
      case UserRole.Customer:
        return query.where('request.customerId = :userId', { userId });
      case UserRole.Provider:
        return query.where(
          `(request.providerId = :userId OR (request.status = :pending AND EXISTS (
             SELECT 1 FROM providers
             WHERE providers.user_id = :userId AND providers.availability = 'AVAILABLE')))`,
          { userId, pending: RequestStatus.Pending },
        );
    }
  }
}

function requestNotFound(): ApiException {
  return new ApiException(HttpStatus.NOT_FOUND, 'REQUEST_NOT_FOUND', 'Service request not found');
}
