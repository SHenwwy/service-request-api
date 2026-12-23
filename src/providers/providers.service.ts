import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { Repository } from 'typeorm';
import { Provider, type ProviderAvailability } from './provider.entity.js';

@Injectable()
export class ProvidersService {
  constructor(@InjectRepository(Provider) private readonly providers: Repository<Provider>) {}

  /**
   * Allowed at any time: going unavailable blocks new accepts but keeps an active request.
   * The row lock this UPDATE takes also makes it wait for an accept in progress, and vice versa.
   */
  async setAvailability(userId: string, availability: ProviderAvailability): Promise<void> {
    const { affected } = await this.providers.update({ userId }, { availability });
    if (affected !== 1) {
      throw new Error(`Provider profile missing for user ${userId}`);
    }
  }
}
