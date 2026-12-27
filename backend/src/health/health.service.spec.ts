/**
 * TEST GUIDE
 * Automated tests for health.service. Covered suite: HealthService. Arrange inputs/mocks,
 * execute the behavior and assert the expected result. These tests document the existing
 * contract; they do not change the application.
 */

import { HealthService } from './health.service';
import type { PrismaService } from '../prisma/prisma.service';

describe('HealthService', () => {
  let service: HealthService;
  let queryRaw: jest.Mock;
  beforeEach(() => {
    queryRaw = jest.fn();
    const prisma = {
      $queryRaw: queryRaw,
    } as unknown as PrismaService;
    service = new HealthService(prisma);
  });
  it('should report database up when the query succeeds', async () => {
    queryRaw.mockResolvedValue([{ result: 1 }]);
    await expect(service.check()).resolves.toEqual({
      status: 'ok',
      checks: {
        service: 'up',
        database: 'up',
      },
    });
    expect(queryRaw).toHaveBeenCalledTimes(1);
  });
  it('should report database down when the query fails', async () => {
    queryRaw.mockRejectedValue(new Error('Database unavailable'));
    await expect(service.check()).resolves.toEqual({
      status: 'error',
      checks: {
        service: 'up',
        database: 'down',
      },
    });
    expect(queryRaw).toHaveBeenCalledTimes(1);
  });
});
