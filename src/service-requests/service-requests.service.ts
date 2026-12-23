import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { EntityManager, Repository, SelectQueryBuilder } from 'typeorm';
import type { AuthenticatedUser } from '../auth/authenticated-user.js';
import { ApiException } from '../common/errors/api-exception.js';
import { violatesConstraint } from '../database/violates-constraint.js';
import { Provider, ProviderAvailability } from '../providers/provider.entity.js';
import { UserRole } from '../users/user.entity.js';
import type { CreateServiceRequestDto } from './dto/create-service-request.dto.js';
import type { ListServiceRequestsQuery } from './dto/list-service-requests.query.js';
import { TRANSITIONS } from './request-transitions.js';
import {
  ONE_ACTIVE_REQUEST_PER_PROVIDER,
  RequestStatus,
  ServiceRequest,
} from './service-request.entity.js';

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

  /**
   * One short transaction, always locking the provider first and the request second.
   *
   * 1. The provider lock puts this provider's own accepts and availability changes in a queue.
   * 2. The conditional UPDATE lets only one provider take a pending request.
   * 3. The partial unique index stops a provider from holding two active requests.
   */
  async accept(providerId: string, id: string): Promise<ServiceRequest> {
    try {
      return await this.requests.manager.transaction('READ COMMITTED', (manager) =>
        this.acceptWithin(manager, providerId, id),
      );
    } catch (error) {
      // Handled out here because PostgreSQL has already aborted the transaction.
      if (violatesConstraint(error, ONE_ACTIVE_REQUEST_PER_PROVIDER)) {
        throw conflict(
          'PROVIDER_HAS_ACTIVE_REQUEST',
          'Complete your active request before accepting another',
        );
      }
      throw error;
    }
  }

  private async acceptWithin(
    manager: EntityManager,
    providerId: string,
    id: string,
  ): Promise<ServiceRequest> {
    const provider = await manager.findOneOrFail(Provider, {
      where: { userId: providerId },
      lock: { mode: 'pessimistic_write' },
    });

    const request = await manager.findOneBy(ServiceRequest, { id });
    if (!request) throw requestNotFound();

    const { from, to } = TRANSITIONS.accept;
    // A retry of an accept that already worked. Checked before availability, which may have
    // changed since then without affecting the assignment.
    if (request.status === to && request.providerId === providerId) return request;

    if (provider.availability !== ProviderAvailability.Available) {
      throw conflict('PROVIDER_UNAVAILABLE', 'Set yourself as available before accepting requests');
    }

    // The status read above may be stale by now. This WHERE clause is what decides the race.
    const { affected } = await manager.update(
      ServiceRequest,
      { id, status: from },
      { status: to, providerId },
    );
    if (affected !== 1) {
      throw conflict('REQUEST_NOT_PENDING', 'This request is no longer available');
    }
    return manager.findOneByOrFail(ServiceRequest, { id });
  }

  async complete(user: AuthenticatedUser, id: string): Promise<ServiceRequest> {
    const { from, to } = TRANSITIONS.complete;
    const { affected } = await this.requests.update(
      { id, providerId: user.id, status: from },
      { status: to },
    );
    return this.resultOf(affected, user, id, 'Only an accepted request can be completed');
  }

  async cancel(user: AuthenticatedUser, id: string): Promise<ServiceRequest> {
    const { from, to } = TRANSITIONS.cancel;
    const { affected } = await this.requests.update(
      { id, customerId: user.id, status: from },
      { status: to },
    );
    return this.resultOf(affected, user, id, 'Only a pending request can be cancelled');
  }

  /**
   * Reading after the UPDATE is safe: completed and cancelled are final, so a successful change
   * cannot be overwritten in between. After a failed one, the read only picks 404 or 409.
   */
  private async resultOf(
    affected: number | undefined,
    user: AuthenticatedUser,
    id: string,
    refusal: string,
  ): Promise<ServiceRequest> {
    const request = await this.findVisible(user, id);
    if (affected !== 1) throw conflict('INVALID_STATUS_TRANSITION', refusal);
    return request;
  }

  /** Scopes every list and read, including the read that follows complete and cancel. */
  private visibleTo({ id: userId, role }: AuthenticatedUser): SelectQueryBuilder<ServiceRequest> {
    const query = this.requests.createQueryBuilder('request');
    switch (role) {
      case UserRole.Customer:
        return query.where('request.customerId = :userId', { userId });
      case UserRole.Provider:
        return query.where(
          `(request.providerId = :userId OR (request.status = :pending AND EXISTS (
             SELECT 1 FROM providers
             WHERE providers.user_id = :userId AND providers.availability = :available)))`,
          { userId, pending: RequestStatus.Pending, available: ProviderAvailability.Available },
        );
    }
  }
}

function conflict(code: string, message: string): ApiException {
  return new ApiException(HttpStatus.CONFLICT, code, message);
}

function requestNotFound(): ApiException {
  return new ApiException(HttpStatus.NOT_FOUND, 'REQUEST_NOT_FOUND', 'Service request not found');
}
