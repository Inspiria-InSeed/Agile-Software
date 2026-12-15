/**
 * TEST GUIDE
 * Automated tests for auth rate limit.service. Covered suites: AuthRateLimitService;
 * Configuration; IP rate limiting; Password login rate limiting. Arrange inputs/mocks,
 * execute the behavior and assert the expected result. These tests document the existing
 * contract; they do not change the application.
 */


import {
  ServiceUnavailableException,
} from '@nestjs/common';
import { createHmac } from 'node:crypto';
import { jest } from '@jest/globals';
import type {
  PrismaService,
} from '../prisma/prisma.service';
import {
  AuthRateLimitService,
} from './auth-rate-limit.service';

describe('AuthRateLimitService', () => {
  const originalEnv = process.env;

  const testSecret =
    'ab'.repeat(32);

  const now = new Date(
    '2026-12-08T10:00:00.000Z',
  );

  const email =
    'student@inspiria.edu.in';

  const ip = '127.0.0.1';

  const googleSubject =
    'google-user-123';

  const userId =
    '550e8400-e29b-41d4-a716-446655440000';

  interface RateEvent {
    id: string;
  }

  const tx = {
    $queryRaw: jest.fn<
      (
        query: TemplateStringsArray,
        ...values: unknown[]
      ) => Promise<unknown[]>
    >(),

    authRateEvent: {
      findMany: jest.fn<
        (
          args: unknown,
        ) => Promise<RateEvent[]>
      >(),

      create: jest.fn<
        (
          args: unknown,
        ) => Promise<RateEvent>
      >(),
    },
  };

  const transactionCompleted =
    jest.fn();

  const transaction = jest.fn<
    (
      callback: (
        client: typeof tx,
      ) => Promise<unknown>,
      options: unknown,
    ) => Promise<unknown>
  >();

  const prisma = {
    $transaction: transaction,
  } as unknown as PrismaService;

  let service: AuthRateLimitService;

  function makeExpectedHash(
    scope: string,
    value: string,
  ): string {
    return createHmac(
      'sha256',
      Buffer.from(testSecret, 'hex'),
    )
      .update(
        JSON.stringify([scope, value]),
        'utf8',
      )
      .digest('hex');
  }

  function makeEvents(
    count: number,
  ): RateEvent[] {
    return Array.from(
      { length: count },
      (_, index) => ({
        id: `event-${index}`,
      }),
    );
  }

  function mockQueries(): void {
    tx.$queryRaw
      .mockResolvedValueOnce([
        { locked: 1 },
      ])
      .mockResolvedValueOnce([
        { now },
      ]);
  }

  beforeEach(() => {
    process.env = {
      ...originalEnv,
      AUTH_RATE_LIMIT_SECRET:
        testSecret,
      AUTH_IP_REQUESTS_PER_MINUTE:
        '30',
      JWT_SECRET:
        'cd'.repeat(32),
      REGISTRATION_OTP_SECRET:
        'ef'.repeat(32),
      REGISTRATION_RATE_LIMIT_SECRET:
        '12'.repeat(32),
    };

    jest.resetAllMocks();

    service =
      new AuthRateLimitService(
        prisma,
      );

    mockQueries();

    tx.authRateEvent.findMany
      .mockResolvedValue([]);

    tx.authRateEvent.create
      .mockResolvedValue({
        id: 'test-event',
      });

    transaction.mockImplementation(
      async (callback) => {
        const result =
          await callback(tx);

        transactionCompleted();

        return result;
      },
    );
  });

  afterEach(() => {
    jest.restoreAllMocks();

    process.env = originalEnv;
  });

  describe('Configuration', () => {
    it('should reject initialization without a rate-limit secret', () => {
      delete process.env.AUTH_RATE_LIMIT_SECRET;

      expect(() =>
        new AuthRateLimitService(
          prisma,
        ),
      ).toThrow(
        'AUTH_RATE_LIMIT_SECRET must contain 64 hexadecimal characters',
      );
    });

    it('should respect the configured IP limit', async () => {
      process.env.AUTH_IP_REQUESTS_PER_MINUTE =
        '100';

      service =
        new AuthRateLimitService(
          prisma,
        );

      await service.reserveIp(ip);

      expect(
        tx.authRateEvent.findMany,
      ).toHaveBeenCalledWith(
        expect.objectContaining({
          take: 100,
        }),
      );
    });
  });

  describe('IP rate limiting', () => {
    it('should reserve an authentication request by IP', async () => {
      await service.reserveIp(ip);

      expect(
        tx.authRateEvent.create,
      ).toHaveBeenCalledWith({
        data: {
          keyHash: makeExpectedHash(
            'auth-ip:v1',
            ip,
          ),
          occurredAt: now,
        },
        select: {
          id: true,
        },
      });
    });

    it('should use a sixty-second rolling window', async () => {
      await service.reserveIp(ip);

      expect(
        tx.authRateEvent.findMany,
      ).toHaveBeenCalledWith({
        where: {
          keyHash: makeExpectedHash(
            'auth-ip:v1',
            ip,
          ),
          occurredAt: {
            gt: new Date(
              now.getTime() - 60_000,
            ),
          },
        },
        orderBy: {
          occurredAt: 'asc',
        },
        take: 30,
        select: {
          id: true,
        },
      });
    });

    it('should allow the thirtieth IP request', async () => {
      tx.authRateEvent.findMany
        .mockResolvedValue(
          makeEvents(29),
        );

      await expect(
        service.reserveIp(ip),
      ).resolves.toBeUndefined();

      expect(
        tx.authRateEvent.create,
      ).toHaveBeenCalledTimes(1);
    });

    it('should reject the thirty-first IP request', async () => {
      tx.authRateEvent.findMany
        .mockResolvedValue(
          makeEvents(30),
        );

      await expect(
        service.reserveIp(ip),
      ).rejects.toMatchObject({
        status: 429,
      });

      expect(
        tx.authRateEvent.create,
      ).not.toHaveBeenCalled();
    });
  });

  describe('Password login rate limiting', () => {
    it('should normalize the submitted email', async () => {
      await service.reservePasswordLogin(
        '  STUDENT@INSPIRIA.EDU.IN  ',
      );

      expect(
        tx.authRateEvent.create,
      ).toHaveBeenCalledWith({
        data: {
          keyHash: makeExpectedHash(
            'auth-password-email:v1',
            email,
          ),
          occurredAt: now,
        },
        select: {
          id: true,
        },
      });
    });

    it('should use a fifteen-minute password login window', async () => {
      await service.reservePasswordLogin(
        email,
      );

      expect(
        tx.authRateEvent.findMany,
      ).toHaveBeenCalledWith({
        where: {
          keyHash: makeExpectedHash(
            'auth-password-email:v1',
            email,
          ),
          occurredAt: {
            gt: new Date(
              now.getTime() - 900_000,
            ),
          },
        },
        orderBy: {
          occurredAt: 'asc',
        },
        take: 10,
        select: {
          id: true,
        },
      });
    });

    it('should allow the tenth password login attempt', async () => {
      tx.authRateEvent.findMany
        .mockResolvedValue(
          makeEvents(9),
        );

      await expect(
        service.reservePasswordLogin(
          email,
        ),
      ).resolves.toBeUndefined();
    });

    it('should reject the eleventh password login attempt', async () => {
      tx.authRateEvent.findMany
        .mockResolvedValue(
          makeEvents(10),
        );

      await expect(
        service.reservePasswordLogin(
          email,
        ),
      ).rejects.toMatchObject({
        status: 429,
      });

      expect(
        tx.authRateEvent.create,
      ).not.toHaveBeenCalled();
    });
  });

  describe('Google login rate limiting', () => {
    it('should reserve a request by Google subject', async () => {
      await service.reserveGoogleLogin(
        googleSubject,
      );

      expect(
        tx.authRateEvent.create,
      ).toHaveBeenCalledWith({
        data: {
          keyHash: makeExpectedHash(
            'auth-google-subject:v1',
            googleSubject,
          ),
          occurredAt: now,
        },
        select: {
          id: true,
        },
      });
    });

    it('should preserve Google subject case sensitivity', async () => {
      const subject =
        'Google-User-ABC';

      await service.reserveGoogleLogin(
        subject,
      );

      expect(
        tx.authRateEvent.create,
      ).toHaveBeenCalledWith({
        data: {
          keyHash: makeExpectedHash(
            'auth-google-subject:v1',
            subject,
          ),
          occurredAt: now,
        },
        select: {
          id: true,
        },
      });
    });

    it('should use a fifteen-minute Google login window', async () => {
      await service.reserveGoogleLogin(
        googleSubject,
      );

      expect(
        tx.authRateEvent.findMany,
      ).toHaveBeenCalledWith({
        where: {
          keyHash: makeExpectedHash(
            'auth-google-subject:v1',
            googleSubject,
          ),
          occurredAt: {
            gt: new Date(
              now.getTime() - 900_000,
            ),
          },
        },
        orderBy: {
          occurredAt: 'asc',
        },
        take: 10,
        select: {
          id: true,
        },
      });
    });

    it('should allow the tenth Google login attempt', async () => {
      tx.authRateEvent.findMany
        .mockResolvedValue(
          makeEvents(9),
        );

      await expect(
        service.reserveGoogleLogin(
          googleSubject,
        ),
      ).resolves.toBeUndefined();
    });

    it('should reject the eleventh Google login attempt', async () => {
      tx.authRateEvent.findMany
        .mockResolvedValue(
          makeEvents(10),
        );

      await expect(
        service.reserveGoogleLogin(
          googleSubject,
        ),
      ).rejects.toMatchObject({
        status: 429,
      });

      expect(
        tx.authRateEvent.create,
      ).not.toHaveBeenCalled();
    });
  });

  describe('Google linking rate limiting', () => {
    it('should reserve a linking request by user identifier', async () => {
      await service.reserveGoogleLink(
        userId,
      );

      expect(
        tx.authRateEvent.create,
      ).toHaveBeenCalledWith({
        data: {
          keyHash: makeExpectedHash(
            'auth-google-link-user:v1',
            userId,
          ),
          occurredAt: now,
        },
        select: {
          id: true,
        },
      });
    });

    it('should normalize UUID case', async () => {
      await service.reserveGoogleLink(
        userId.toUpperCase(),
      );

      expect(
        tx.authRateEvent.create,
      ).toHaveBeenCalledWith({
        data: {
          keyHash: makeExpectedHash(
            'auth-google-link-user:v1',
            userId,
          ),
          occurredAt: now,
        },
        select: {
          id: true,
        },
      });
    });

    it('should use a fifteen-minute Google linking window', async () => {
      await service.reserveGoogleLink(
        userId,
      );

      expect(
        tx.authRateEvent.findMany,
      ).toHaveBeenCalledWith({
        where: {
          keyHash: makeExpectedHash(
            'auth-google-link-user:v1',
            userId,
          ),
          occurredAt: {
            gt: new Date(
              now.getTime() - 900_000,
            ),
          },
        },
        orderBy: {
          occurredAt: 'asc',
        },
        take: 5,
        select: {
          id: true,
        },
      });
    });

    it('should allow the fifth Google linking attempt', async () => {
      tx.authRateEvent.findMany
        .mockResolvedValue(
          makeEvents(4),
        );

      await expect(
        service.reserveGoogleLink(
          userId,
        ),
      ).resolves.toBeUndefined();
    });

    it('should reject the sixth Google linking attempt', async () => {
      tx.authRateEvent.findMany
        .mockResolvedValue(
          makeEvents(5),
        );

      await expect(
        service.reserveGoogleLink(
          userId,
        ),
      ).rejects.toMatchObject({
        status: 429,
      });

      expect(
        tx.authRateEvent.create,
      ).not.toHaveBeenCalled();
    });
  });

  describe('Identifier protection', () => {
    it('should store an HMAC-SHA256 key instead of a plaintext email', async () => {
      await service.reservePasswordLogin(
        email,
      );

      const calls = JSON.stringify(
        tx.authRateEvent.create.mock.calls,
      );

      expect(calls)
        .not.toContain(email);

      expect(calls)
        .toContain(
          makeExpectedHash(
            'auth-password-email:v1',
            email,
          ),
        );
    });

    it('should use independent keys for different authentication scopes', async () => {
      const identifier = userId;

      await service.reservePasswordLogin(
        identifier,
      );

      mockQueries();

      await service.reserveGoogleLogin(
        identifier,
      );

      mockQueries();

      await service.reserveGoogleLink(
        identifier,
      );

      const expectedKeys = [
        makeExpectedHash(
          'auth-password-email:v1',
          identifier,
        ),
        makeExpectedHash(
          'auth-google-subject:v1',
          identifier,
        ),
        makeExpectedHash(
          'auth-google-link-user:v1',
          identifier,
        ),
      ];

      expect(
        new Set(expectedKeys).size,
      ).toBe(3);

      for (
        const [index, keyHash]
        of expectedKeys.entries()
      ) {
        expect(
          tx.authRateEvent.create,
        ).toHaveBeenNthCalledWith(
          index + 1,
          {
            data: {
              keyHash,
              occurredAt: now,
            },
            select: {
              id: true,
            },
          },
        );
      }
    });

    it('should produce different hashes for different email addresses', async () => {
      await service.reservePasswordLogin(
        email,
      );

      mockQueries();

      const otherEmail =
        'another@inspiria.edu.in';

      await service.reservePasswordLogin(
        otherEmail,
      );

      expect(
        tx.authRateEvent.create,
      ).toHaveBeenNthCalledWith(
        1,
        {
          data: {
            keyHash: makeExpectedHash(
              'auth-password-email:v1',
              email,
            ),
            occurredAt: now,
          },
          select: {
            id: true,
          },
        },
      );

      expect(
        tx.authRateEvent.create,
      ).toHaveBeenNthCalledWith(
        2,
        {
          data: {
            keyHash: makeExpectedHash(
              'auth-password-email:v1',
              otherEmail,
            ),
            occurredAt: now,
          },
          select: {
            id: true,
          },
        },
      );
    });

    it('should reject an empty identifier', async () => {
      await expect(
        service.reservePasswordLogin(
          '   ',
        ),
      ).rejects.toThrow(
        ServiceUnavailableException,
      );

      expect(transaction)
        .not.toHaveBeenCalled();
    });
  });

  describe('Transaction security', () => {
    it('should acquire a PostgreSQL advisory transaction lock', async () => {
      await service.reserveIp(ip);

      const query =
        tx.$queryRaw.mock.calls[0][0]
          .join('');

      expect(query)
        .toContain(
          'pg_advisory_xact_lock',
        );

      expect(
        tx.$queryRaw.mock.calls[0][1],
      ).toBe(
        makeExpectedHash(
          'auth-ip:v1',
          ip,
        ),
      );
    });

    it('should read database time after acquiring the lock', async () => {
      await service.reserveIp(ip);

      const clockQuery =
        tx.$queryRaw.mock.calls[1][0]
          .join('');

      expect(clockQuery)
        .toContain(
          'clock_timestamp()',
        );

      expect(
        tx.$queryRaw.mock.invocationCallOrder[0],
      ).toBeLessThan(
        tx.$queryRaw.mock.invocationCallOrder[1],
      );
    });

    it('should check the rate limit before reserving an event', async () => {
      await service.reserveIp(ip);

      expect(
        tx.authRateEvent.findMany
          .mock.invocationCallOrder[0],
      ).toBeLessThan(
        tx.authRateEvent.create
          .mock.invocationCallOrder[0],
      );
    });

    it('should use a bounded database transaction', async () => {
      await service.reserveIp(ip);

      expect(transaction)
        .toHaveBeenCalledWith(
          expect.any(Function),
          {
            isolationLevel:
              'ReadCommitted',
            maxWait: 10000,
            timeout: 10000,
          },
        );
    });

    it('should complete the reservation transaction before returning', async () => {
      await service.reserveIp(ip);

      expect(
        transactionCompleted,
      ).toHaveBeenCalledTimes(1);
    });

    it('should reject requests when the rate limit is already exceeded', async () => {
      tx.authRateEvent.findMany
        .mockResolvedValue(
          makeEvents(30),
        );

      await expect(
        service.reserveIp(ip),
      ).rejects.toMatchObject({
        status: 429,
        message:
          'Too many authentication requests',
      });

      expect(
        transactionCompleted,
      ).not.toHaveBeenCalled();
    });
  });

  describe('Database failure handling', () => {
    it('should reject requests when the advisory lock cannot be confirmed', async () => {
      tx.$queryRaw.mockReset();

      tx.$queryRaw
        .mockResolvedValueOnce([]);

      await expect(
        service.reserveIp(ip),
      ).rejects.toThrow(
        ServiceUnavailableException,
      );

      expect(
        tx.authRateEvent.findMany,
      ).not.toHaveBeenCalled();

      expect(
        tx.authRateEvent.create,
      ).not.toHaveBeenCalled();
    });

    it('should reject requests when database time is unavailable', async () => {
      tx.$queryRaw.mockReset();

      tx.$queryRaw
        .mockResolvedValueOnce([
          { locked: 1 },
        ])
        .mockResolvedValueOnce([]);

      await expect(
        service.reserveIp(ip),
      ).rejects.toThrow(
        ServiceUnavailableException,
      );

      expect(
        tx.authRateEvent.create,
      ).not.toHaveBeenCalled();
    });

    it('should reject an invalid database timestamp', async () => {
      tx.$queryRaw.mockReset();

      tx.$queryRaw
        .mockResolvedValueOnce([
          { locked: 1 },
        ])
        .mockResolvedValueOnce([
          { now: new Date(NaN) },
        ]);

      await expect(
        service.reserveIp(ip),
      ).rejects.toThrow(
        ServiceUnavailableException,
      );

      expect(
        tx.authRateEvent.create,
      ).not.toHaveBeenCalled();
    });

    it('should propagate rate-limit lookup failures', async () => {
      tx.authRateEvent.findMany
        .mockRejectedValue(
          new Error(
            'Database lookup failed',
          ),
        );

      await expect(
        service.reserveIp(ip),
      ).rejects.toThrow(
        'Database lookup failed',
      );

      expect(
        tx.authRateEvent.create,
      ).not.toHaveBeenCalled();
    });

    it('should propagate event insertion failures', async () => {
      tx.authRateEvent.create
        .mockRejectedValue(
          new Error(
            'Rate event insertion failed',
          ),
        );

      await expect(
        service.reserveIp(ip),
      ).rejects.toThrow(
        'Rate event insertion failed',
      );

      expect(
        transactionCompleted,
      ).not.toHaveBeenCalled();
    });

    it('should reject authentication reservations when the database commit fails', async () => {
      transaction.mockImplementationOnce(
        async (callback) => {
          await callback(tx);

          throw new Error(
            'Transaction commit failed',
          );
        },
      );

      await expect(
        service.reserveIp(ip),
      ).rejects.toThrow(
        'Transaction commit failed',
      );

      expect(
        transactionCompleted,
      ).not.toHaveBeenCalled();
    });
  });
});
