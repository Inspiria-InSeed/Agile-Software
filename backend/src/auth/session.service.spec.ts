
import {
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { jest } from '@jest/globals';
import type {
  PrismaService,
} from '../prisma/prisma.service';
import {
  getPasswordCredentialFingerprint,
} from './password-auth.service';
import {
  TokenService,
} from './token.service';
import type {
  AccessTokenClaims,
} from './token.service';
import {
  SessionService,
} from './session.service';

interface TestAccount {
  id: string;
  name: string;
  email: string;
  passwordHash: string | null;
  globalRole: string;
  status: string;
}

describe('SessionService', () => {
  const originalEnv = process.env;

  const testSecret = 'ab'.repeat(32);

  const userId =
    '550e8400-e29b-41d4-a716-446655440000';

  const issuedAt = new Date(
    '2026-12-08T10:00:00.000Z',
  );

  const dayMs =
    24 * 60 * 60 * 1000;

  const expiresAt = new Date(
    issuedAt.getTime() + 7 * dayMs,
  );

  const passwordHash =
    '$argon2id$synthetic-test-password-hash';

  const email =
    'student@inspiria.edu.in';

  const identity = {
    userId,
    email,
    credentialFingerprint:
      getPasswordCredentialFingerprint(
        passwordHash,
      ),
  };

  function createAccount(
    overrides: Partial<TestAccount> = {},
  ): TestAccount {
    return {
      id: userId,
      name: 'Test Student',
      email,
      passwordHash,
      globalRole: 'STUDENT',
      status: 'ACTIVE',
      ...overrides,
    };
  }

  const tx = {
    $queryRaw: jest.fn<
      (
        query: TemplateStringsArray,
        ...values: unknown[]
      ) => Promise<unknown[]>
    >(),

    user: {
      findUnique: jest.fn<
        (
          args: unknown,
        ) => Promise<TestAccount | null>
      >(),
    },

    authSession: {
      create: jest.fn<
        (args: unknown) => Promise<{
          id: string;
        }>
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

  let jwtService: JwtService;

  let tokenService: TokenService;

  let service: SessionService;

  beforeEach(() => {
    process.env = {
      ...originalEnv,
      JWT_SECRET: testSecret,
      JWT_EXPIRES_IN: '15m',
    };

    jest.resetAllMocks();

    jwtService = new JwtService();

    tokenService = new TokenService(
      jwtService,
    );

    service = new SessionService(
      prisma,
      tokenService,
    );

    tx.$queryRaw
      .mockResolvedValueOnce([
        { id: userId },
      ])
      .mockResolvedValueOnce([
        { now: issuedAt },
      ]);

    tx.user.findUnique.mockResolvedValue(
      createAccount(),
    );

    tx.authSession.create.mockResolvedValue({
      id: '550e8400-e29b-41d4-a716-446655440001',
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

  function verifyAccessToken(
    token: string,
  ) {
    return jwtService.verifyAsync<
      AccessTokenClaims
    >(token, {
      secret: Buffer.from(
        testSecret,
        'hex',
      ),
      algorithms: ['HS256'],
      issuer: 'inseed-agile-api',
      audience: 'inseed-agile',
      clockTimestamp: Math.floor(
        issuedAt.getTime() / 1000,
      ),
    });
  }

  describe('Successful session creation', () => {
    it('should create a session for an active Student', async () => {
      const result =
        await service.createPasswordSession(
          identity,
        );

      expect(result.response.user).toEqual({
        id: userId,
        name: 'Test Student',
        email,
        globalRole: 'STUDENT',
        status: 'ACTIVE',
      });

      expect(result.response.tokenType)
        .toBe('Bearer');

      expect(result.response.expiresIn)
        .toBe(900);
    });

    it('should create a session for an active Teacher', async () => {
      tx.user.findUnique.mockResolvedValue(
        createAccount({
          name: 'Test Teacher',
          globalRole: 'TEACHER',
        }),
      );

      const result =
        await service.createPasswordSession(
          identity,
        );

      expect(result.response.user)
        .toMatchObject({
          name: 'Test Teacher',
          globalRole: 'TEACHER',
          status: 'ACTIVE',
        });
    });

    it('should use a bounded database transaction', async () => {
      await service.createPasswordSession(
        identity,
      );

      expect(transaction)
        .toHaveBeenCalledWith(
          expect.any(Function),
          {
            isolationLevel: 'ReadCommitted',
            maxWait: 10000,
            timeout: 10000,
          },
        );
    });

    it('should lock the account before rechecking its state', async () => {
      await service.createPasswordSession(
        identity,
      );

      const lockQuery =
        tx.$queryRaw.mock.calls[0][0]
          .join('');

      expect(lockQuery)
        .toContain('FOR UPDATE');

      expect(
        tx.$queryRaw.mock.calls[0][1],
      ).toBe(userId);

      expect(
        tx.$queryRaw.mock.invocationCallOrder[0],
      ).toBeLessThan(
        tx.user.findUnique.mock.invocationCallOrder[0],
      );
    });

    it('should use the database clock after account verification', async () => {
      await service.createPasswordSession(
        identity,
      );

      const clockQuery =
        tx.$queryRaw.mock.calls[1][0]
          .join('');

      expect(clockQuery)
        .toContain('clock_timestamp()');

      expect(
        tx.user.findUnique.mock.invocationCallOrder[0],
      ).toBeLessThan(
        tx.$queryRaw.mock.invocationCallOrder[1],
      );
    });

    it('should store only the refresh hash and session metadata', async () => {
      const result =
        await service.createPasswordSession(
          identity,
        );

      const sessionId =
        result.refreshToken.split('.')[0];

      const refreshHash =
        tokenService.hashRefreshToken(
          result.refreshToken,
        );

      expect(tx.authSession.create)
        .toHaveBeenCalledWith({
          data: {
            id: sessionId,
            userId,
            refreshHash,
            createdAt: issuedAt,
            expiresAt,
            revokedAt: null,
          },
          select: {
            id: true,
          },
        });

      expect(
        JSON.stringify(
          tx.authSession.create.mock.calls,
        ),
      ).not.toContain(
        result.refreshToken,
      );
    });

    it('should set an initial seven-day refresh expiry', async () => {
      const result =
        await service.createPasswordSession(
          identity,
        );

      expect(result.refreshExpiresAt)
        .toEqual(expiresAt);
    });

    it('should bind the access token to the persisted session', async () => {
      const result =
        await service.createPasswordSession(
          identity,
        );

      const claims =
        await verifyAccessToken(
          result.response.accessToken,
        );

      expect(claims.sub)
        .toBe(userId);

      expect(claims.sid)
        .toBe(
          result.refreshToken.split('.')[0],
        );

      expect(claims.tokenUse)
        .toBe('access');
    });

    it('should create independent sessions for multiple devices', async () => {
      const first =
        await service.createPasswordSession(
          identity,
        );

      tx.$queryRaw
        .mockResolvedValueOnce([
          { id: userId },
        ])
        .mockResolvedValueOnce([
          { now: issuedAt },
        ]);

      const second =
        await service.createPasswordSession(
          identity,
        );

      expect(first.refreshToken)
        .not.toBe(second.refreshToken);

      expect(
        first.refreshToken.split('.')[0],
      ).not.toBe(
        second.refreshToken.split('.')[0],
      );

      expect(first.response.accessToken)
        .not.toBe(
          second.response.accessToken,
        );

      expect(tx.authSession.create)
        .toHaveBeenCalledTimes(2);
    });

    it('should return credentials only after the transaction completes', async () => {
      await service.createPasswordSession(
        identity,
      );

      expect(transactionCompleted)
        .toHaveBeenCalledTimes(1);
    });

    it('should exclude sensitive credentials from the JSON response', async () => {
      const result =
        await service.createPasswordSession(
          identity,
        );

      expect(
        Object.keys(result.response).sort(),
      ).toEqual(
        [
          'accessToken',
          'tokenType',
          'expiresIn',
          'user',
        ].sort(),
      );

      expect(
        Object.keys(
          result.response.user,
        ).sort(),
      ).toEqual(
        [
          'id',
          'name',
          'email',
          'globalRole',
          'status',
        ].sort(),
      );

      const json = JSON.stringify(
        result.response,
      );

      expect(json)
        .not.toContain(passwordHash);

      expect(json)
        .not.toContain(
          identity.credentialFingerprint,
        );

      expect(json)
        .not.toContain(
          result.refreshToken,
        );

      expect(json)
        .not.toContain(
          tokenService.hashRefreshToken(
            result.refreshToken,
          ),
        );
    });
  });

  describe('Account revalidation', () => {
    it('should reject a deleted account', async () => {
      tx.$queryRaw.mockReset();

      tx.$queryRaw
        .mockResolvedValueOnce([]);

      await expect(
        service.createPasswordSession(
          identity,
        ),
      ).rejects.toThrow(
        UnauthorizedException,
      );

      expect(tx.user.findUnique)
        .not.toHaveBeenCalled();

      expect(tx.authSession.create)
        .not.toHaveBeenCalled();
    });

    it('should reject an account missing during revalidation', async () => {
      tx.user.findUnique
        .mockResolvedValue(null);

      await expect(
        service.createPasswordSession(
          identity,
        ),
      ).rejects.toThrow(
        UnauthorizedException,
      );

      expect(tx.authSession.create)
        .not.toHaveBeenCalled();
    });

    it.each([
      'PENDING',
      'DISABLED',
      'INACTIVE',
      'REJECTED',
      'UNKNOWN',
    ])('should reject an account with status %s', async (
      status,
    ) => {
      tx.user.findUnique.mockResolvedValue(
        createAccount({
          status,
        }),
      );

      await expect(
        service.createPasswordSession(
          identity,
        ),
      ).rejects.toThrow(
        UnauthorizedException,
      );

      expect(tx.authSession.create)
        .not.toHaveBeenCalled();
    });

    it.each([
      'ADMIN',
      'LEADER',
      'UNKNOWN',
    ])('should reject an unsupported global role %s', async (
      globalRole,
    ) => {
      tx.user.findUnique.mockResolvedValue(
        createAccount({
          globalRole,
        }),
      );

      await expect(
        service.createPasswordSession(
          identity,
        ),
      ).rejects.toThrow(
        UnauthorizedException,
      );

      expect(tx.authSession.create)
        .not.toHaveBeenCalled();
    });

    it('should reject an account whose email has changed', async () => {
      tx.user.findUnique.mockResolvedValue(
        createAccount({
          email: 'changed@inspiria.edu.in',
        }),
      );

      await expect(
        service.createPasswordSession(
          identity,
        ),
      ).rejects.toThrow(
        UnauthorizedException,
      );

      expect(tx.authSession.create)
        .not.toHaveBeenCalled();
    });

    it('should reject an account whose password has changed', async () => {
      tx.user.findUnique.mockResolvedValue(
        createAccount({
          passwordHash:
            '$argon2id$replacement-hash',
        }),
      );

      await expect(
        service.createPasswordSession(
          identity,
        ),
      ).rejects.toThrow(
        'Invalid email or password',
      );

      expect(tx.authSession.create)
        .not.toHaveBeenCalled();
    });

    it.each([
      null,
      '',
    ])('should reject an account without a usable password hash', async (
      hash,
    ) => {
      tx.user.findUnique.mockResolvedValue(
        createAccount({
          passwordHash: hash,
        }),
      );

      await expect(
        service.createPasswordSession(
          identity,
        ),
      ).rejects.toThrow(
        UnauthorizedException,
      );

      expect(tx.authSession.create)
        .not.toHaveBeenCalled();
    });

    it('should reject an invalid credential fingerprint', async () => {
      await expect(
        service.createPasswordSession({
          ...identity,
          credentialFingerprint:
            'invalid-fingerprint',
        }),
      ).rejects.toThrow(
        UnauthorizedException,
      );

      expect(tx.authSession.create)
        .not.toHaveBeenCalled();
    });
  });

  describe('Transaction failure handling', () => {
    it('should reject an unavailable database clock', async () => {
      tx.$queryRaw.mockReset();

      tx.$queryRaw
        .mockResolvedValueOnce([
          { id: userId },
        ])
        .mockResolvedValueOnce([]);

      await expect(
        service.createPasswordSession(
          identity,
        ),
      ).rejects.toThrow(
        'Unable to obtain database issuance time',
      );

      expect(tx.authSession.create)
        .not.toHaveBeenCalled();
    });

    it('should reject an invalid database timestamp', async () => {
      tx.$queryRaw.mockReset();

      tx.$queryRaw
        .mockResolvedValueOnce([
          { id: userId },
        ])
        .mockResolvedValueOnce([
          { now: new Date(NaN) },
        ]);

      await expect(
        service.createPasswordSession(
          identity,
        ),
      ).rejects.toThrow(
        'Unable to obtain database issuance time',
      );

      expect(tx.authSession.create)
        .not.toHaveBeenCalled();
    });

    it('should not issue an access token when session insertion fails', async () => {
      const signSpy = jest.spyOn(
        tokenService,
        'issueAccessToken',
      );

      tx.authSession.create.mockRejectedValue(
        new Error('Database insertion failed'),
      );

      await expect(
        service.createPasswordSession(
          identity,
        ),
      ).rejects.toThrow(
        'Database insertion failed',
      );

      expect(signSpy)
        .not.toHaveBeenCalled();

      expect(transactionCompleted)
        .not.toHaveBeenCalled();
    });

    it('should abort the transaction when JWT signing fails', async () => {
      jest.spyOn(
        tokenService,
        'issueAccessToken',
      ).mockRejectedValueOnce(
        new Error('Token signing failed'),
      );

      await expect(
        service.createPasswordSession(
          identity,
        ),
      ).rejects.toThrow(
        'Token signing failed',
      );

      expect(tx.authSession.create)
        .toHaveBeenCalledTimes(1);

      expect(transactionCompleted)
        .not.toHaveBeenCalled();
    });

    it('should not return credentials when transaction commit fails', async () => {
      transaction.mockImplementationOnce(
        async (callback) => {
          await callback(tx);

          throw new Error(
            'Transaction commit failed',
          );
        },
      );

      await expect(
        service.createPasswordSession(
          identity,
        ),
      ).rejects.toThrow(
        'Transaction commit failed',
      );

      expect(transactionCompleted)
        .not.toHaveBeenCalled();
    });
  });
});
