/**
 * TEST GUIDE
 * Automated tests for registration rate limit.service. Covered suite:
 * RegistrationRateLimitService. Arrange inputs/mocks, execute the behavior and assert the
 * expected result. These tests document the existing contract; they do not change the
 * application.
 */


import { HttpException } from '@nestjs/common';
import type { PrismaService } from '../prisma/prisma.service';
import type { Prisma } from '../generated/prisma/client';
import {
  RegistrationRateLimitService,
} from './registration-rate-limit.service';

describe('RegistrationRateLimitService', () => {
  const originalEnv = process.env;

  const now = new Date(
    '2026-12-06T12:00:00.000Z',
  );

  const keyHash = 'a'.repeat(64);

  const tx = {
    $queryRaw: jest.fn(),
    registrationRateEvent: {
      deleteMany: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
    },
  };

  const prisma = {
    $transaction: jest.fn(),
  };

  const client =
    tx as unknown as Prisma.TransactionClient;

  let service: RegistrationRateLimitService;

  beforeEach(() => {
    jest.resetAllMocks();

    process.env = {
      ...originalEnv,
      REGISTRATION_RATE_LIMIT_SECRET:
        'ab'.repeat(32),
      REGISTRATION_IP_REQUESTS_PER_MINUTE:
        '30',
    };

    prisma.$transaction.mockImplementation(
      async (
        callback: (
          client: typeof tx,
        ) => Promise<unknown>,
      ) => callback(tx),
    );

    tx.$queryRaw.mockResolvedValue([
      { now },
    ]);

    tx.registrationRateEvent.deleteMany
      .mockResolvedValue({ count: 0 });

    tx.registrationRateEvent.findMany
      .mockResolvedValue([]);

    tx.registrationRateEvent.create
      .mockResolvedValue({ id: 'test-event' });

    service =
      new RegistrationRateLimitService(
        prisma as unknown as PrismaService,
      );
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it('should reject a missing rate-limit secret', () => {
    delete process.env
      .REGISTRATION_RATE_LIMIT_SECRET;

    expect(
      () => new RegistrationRateLimitService(
        prisma as unknown as PrismaService,
      ),
    ).toThrow();
  });

  it('should reject an invalid IP limit', () => {
    process.env
      .REGISTRATION_IP_REQUESTS_PER_MINUTE = '0';

    expect(
      () => new RegistrationRateLimitService(
        prisma as unknown as PrismaService,
      ),
    ).toThrow();
  });

  it('should hash and normalize email identifiers', async () => {
    const first = await service.lockEmail(
      client,
      'student@inspiria.edu.in',
    );

    const second = await service.lockEmail(
      client,
      ' STUDENT@INSPIRIA.EDU.IN ',
    );

    expect(first).toMatch(/^[a-f0-9]{64}$/);
    expect(first).toBe(second);
    expect(first).not.toBe(
      'student@inspiria.edu.in',
    );
  });

  it('should reserve the first email send', async () => {
    const result = await service.reserveEmail(
      client,
      keyHash,
      now,
    );

    expect(result).toEqual({
      sendCount: 1,
      windowStartedAt: now,
    });

    expect(
      tx.registrationRateEvent.create,
    ).toHaveBeenCalledTimes(1);
  });

  it('should use the previous rolling hour', async () => {
    await service.reserveEmail(
      client,
      keyHash,
      now,
    );

    expect(
      tx.registrationRateEvent.findMany,
    ).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          keyHash,
          occurredAt: {
            gt: new Date(
              now.getTime() - 3_600_000,
            ),
          },
        },
        take: 5,
      }),
    );
  });

  it('should remove events outside the rolling window', async () => {
    await service.reserveEmail(
      client,
      keyHash,
      now,
    );

    expect(
      tx.registrationRateEvent.deleteMany,
    ).toHaveBeenCalledWith({
      where: {
        keyHash,
        occurredAt: {
          lte: new Date(
            now.getTime() - 3_600_000,
          ),
        },
      },
    });
  });

  it('should allow the fifth email send', async () => {
    tx.registrationRateEvent.findMany
      .mockResolvedValue(
        [300, 240, 180, 120].map(
          (seconds) => ({
            occurredAt: new Date(
              now.getTime() - seconds * 1000,
            ),
          }),
        ),
      );

    const result = await service.reserveEmail(
      client,
      keyHash,
      now,
    );

    expect(result.sendCount).toBe(5);
  });

  it('should reject the sixth email send', async () => {
    tx.registrationRateEvent.findMany
      .mockResolvedValue(
        [360, 300, 240, 180, 120].map(
          (seconds) => ({
            occurredAt: new Date(
              now.getTime() - seconds * 1000,
            ),
          }),
        ),
      );

    await expect(
      service.reserveEmail(
        client,
        keyHash,
        now,
      ),
    ).rejects.toMatchObject({
      status: 429,
    });

    expect(
      tx.registrationRateEvent.create,
    ).not.toHaveBeenCalled();
  });

  it('should enforce the resend cooldown', async () => {
    tx.registrationRateEvent.findMany
      .mockResolvedValue([
        {
          occurredAt: new Date(
            now.getTime() - 59_999,
          ),
        },
      ]);

    await expect(
      service.reserveEmail(
        client,
        keyHash,
        now,
      ),
    ).rejects.toBeInstanceOf(HttpException);

    expect(
      tx.registrationRateEvent.create,
    ).not.toHaveBeenCalled();
  });

  it('should allow resend at the exact cooldown boundary', async () => {
    tx.registrationRateEvent.findMany
      .mockResolvedValue([
        {
          occurredAt: new Date(
            now.getTime() - 60_000,
          ),
        },
      ]);

    const result = await service.reserveEmail(
      client,
      keyHash,
      now,
    );

    expect(result.sendCount).toBe(2);
  });

  it('should reserve an IP request', async () => {
    await service.reserveIp('127.0.0.1');

    expect(prisma.$transaction)
      .toHaveBeenCalledTimes(1);

    expect(
      tx.registrationRateEvent.create,
    ).toHaveBeenCalledTimes(1);
  });

  it('should reject excessive requests from an IP', async () => {
    tx.registrationRateEvent.findMany
      .mockResolvedValue(
        Array.from(
          { length: 30 },
          () => ({ occurredAt: now }),
        ),
      );

    await expect(
      service.reserveIp('127.0.0.1'),
    ).rejects.toMatchObject({
      status: 429,
    });

    expect(
      tx.registrationRateEvent.create,
    ).not.toHaveBeenCalled();
  });
});
