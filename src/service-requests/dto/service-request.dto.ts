import type { RequestStatus, ServiceRequest } from '../service-request.entity.js';
import { CoordinatesDto } from './coordinates.dto.js';

/** What the API returns. Listed field by field, so a new column is never exposed by accident. */
export class ServiceRequestDto {
  id!: string;
  customerId!: string;
  providerId!: string | null;
  status!: RequestStatus;
  pickup!: CoordinatesDto;
  destination!: CoordinatesDto;
  createdAt!: Date;
  updatedAt!: Date;

  static from(request: ServiceRequest): ServiceRequestDto {
    return {
      id: request.id,
      customerId: request.customerId,
      providerId: request.providerId,
      status: request.status,
      pickup: { latitude: request.pickupLatitude, longitude: request.pickupLongitude },
      destination: {
        latitude: request.destinationLatitude,
        longitude: request.destinationLongitude,
      },
      createdAt: request.createdAt,
      updatedAt: request.updatedAt,
    };
  }
}

export class ServiceRequestPageDto {
  data!: ServiceRequestDto[];
  total!: number;
  limit!: number;
  offset!: number;
}
