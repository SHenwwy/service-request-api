import type { DataSource } from 'typeorm';
import { hashPassword } from '../auth/passwords.js';
import type { Env } from '../config/env.js';
import { Provider, ProviderAvailability } from '../providers/provider.entity.js';
import { ServiceRequest } from '../service-requests/service-request.entity.js';
import { User, UserRole } from '../users/user.entity.js';

/** Local test accounts only, which is why the password is public and production is refused. */
export const SEED_PASSWORD = 'Password123!';

const { Available, Unavailable } = ProviderAvailability;

const customers = [
  { id: '10000000-0000-4000-8000-000000000001', email: 'customer1@example.com' },
  { id: '10000000-0000-4000-8000-000000000002', email: 'customer2@example.com' },
];
const providers = [
  { id: '20000000-0000-4000-8000-000000000001', email: 'provider1@example.com', is: Available },
  { id: '20000000-0000-4000-8000-000000000002', email: 'provider2@example.com', is: Available },
  { id: '20000000-0000-4000-8000-000000000003', email: 'provider3@example.com', is: Unavailable },
];
const pendingRequests = customers.map(({ id: customerId }, index) => ({
  id: `30000000-0000-4000-8000-00000000000${index + 1}`,
  customerId,
  pickupLatitude: 30.0444,
  pickupLongitude: 31.2357,
  destinationLatitude: 29.9792,
  destinationLongitude: 31.1342,
}));

/** Fixed ids plus ON CONFLICT DO NOTHING make this safe to repeat without resetting any state. */
export async function seed(db: DataSource, environment: Env['NODE_ENV']): Promise<void> {
  if (environment === 'production') {
    throw new Error('Refusing to seed test accounts in production');
  }
  const passwordHash = await hashPassword(SEED_PASSWORD);

  const users = [
    ...customers.map(({ id, email }) => ({ id, email, role: UserRole.Customer, passwordHash })),
    ...providers.map(({ id, email }) => ({ id, email, role: UserRole.Provider, passwordHash })),
  ];

  await db.transaction(async (manager) => {
    await manager.createQueryBuilder().insert().into(User).values(users).orIgnore().execute();
    await manager
      .createQueryBuilder()
      .insert()
      .into(Provider)
      .values(providers.map(({ id, is }) => ({ userId: id, availability: is })))
      .orIgnore()
      .execute();
    await manager
      .createQueryBuilder()
      .insert()
      .into(ServiceRequest)
      .values(pendingRequests)
      .orIgnore()
      .execute();
  });
}
