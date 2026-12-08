
import {
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { jest } from '@jest/globals';
import type {
  PrismaService,
} from '../prisma/prisma.service';
import type {
  GoogleAuthService,
  GoogleUserIdentity,
} from './google-auth.service';
import {
  GoogleLoginService,
} from './google-login.service';
import {
  SessionService,
} from './session.service';
import {
  TokenService,
} from './token.service';
import type {
  AccessTokenClaims,
} from './token.service';

interface TestAccount {
  id: string;
  name: string;
  email: string;
  passwordHash: string | null;
  googleSubject: string | null;
  globalRole: string;
  status: string;
}

describe('GoogleLoginService', () => {
  const originalEnv = process.env;

  const testSecret = 'ab'.repeat(32);

  const userId =
    '550e8400-e29b-41d4-a716-446655440000';

  const issuedAt = new Date(
    '2026-12-08T10:00:00.000Z',
  );

  const expiresAt = new Date(
    issuedAt.getTime() +
      7 * 24 * 60 * 60 * 1000,
  );

  const idToken =
    'header.payload.signature';

  const identity: GoogleUserIdentity = {
    googleSubject: 'google-user-123',
    email: 'student@inspiria.edu.in',
    name: 'Google Profile Name',
  };

  function createAccount(
    overrides: Partial<TestAccount> = {},
  ): TestAccount {
    return {
      id: userId,
      name: 'Registered Student Name',
      email: identity.email,
      passwordHash:
        '$argon2id$synthetic-test-hash',
      googleSubject:
        identity.googleSubject,
      globalRole: 'STUDENT',
      status: 'ACTIVE',
      ...overrides,
    };
  }

  const verifyIdToken = jest.fn<
    (
      token: string,
    ) => Promise<GoogleUserIdentity>
  >();

  const googleAuthService = {
    verifyIdToken,
  } as unknown as GoogleAuthService;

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
  let sessionService: SessionService;
  let service: GoogleLoginService;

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

    sessionService = new SessionService(
      prisma,
      tokenService,
    );

    service = new GoogleLoginService(
      googleAuthService,
      sessionService,
    );

    verifyIdToken.mockResolvedValue(
      identity,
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

  function login() {
    return service.login({
      idToken,
    });
  }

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

  describe('Successful Google login', () => {
    it('should authenticate an active linked Student', async () => {
      const result = await login();

      expect(result.response.user).toEqual({
        id: userId,
        name: 'Registered Student Name',
        email: identity.email,
        globalRole: 'STUDENT',
        status: 'ACTIVE',
      });

      expect(result.response.tokenType)
        .toBe('Bearer');

      expect(result.response.expiresIn)
        .toBe(900);
    });

    it('should authenticate an active linked Teacher', async () => {
      const teacherIdentity = {
        ...identity,
        googleSubject: 'google-teacher-123',
        email: 'teacher@inspiria.edu.in',
      };

      verifyIdToken.mockResolvedValue(
        teacherIdentity,
      );

      tx.user.findUnique.mockResolvedValue(
        createAccount({
          name: 'Registered Teacher',
          email: teacherIdentity.email,
          googleSubject:
            teacherIdentity.googleSubject,
          globalRole: 'TEACHER',
        }),
      );

      const result = await login();

      expect(result.response.user)
        .toMatchObject({
          name: 'Registered Teacher',
          email: teacherIdentity.email,
          globalRole: 'TEACHER',
          status: 'ACTIVE',
        });
    });

    it('should not require password verification for linked Google authentication', async () => {
      tx.user.findUnique.mockResolvedValue(
        createAccount({
          passwordHash: null,
        }),
      );

      await expect(login())
        .resolves.toMatchObject({
          response: {
            user: {
              id: userId,
            },
          },
        });
    });

    it('should verify the Google token before starting a database transaction', async () => {
      await login();

      expect(verifyIdToken)
        .toHaveBeenCalledWith(idToken);

      expect(
        verifyIdToken.mock.invocationCallOrder[0],
      ).toBeLessThan(
        transaction.mock.invocationCallOrder[0],
      );
    });

    it('should find and lock the account by its verified Google subject', async () => {
      await login();

      const query =
        tx.$queryRaw.mock.calls[0][0]
          .join('');

      expect(query)
        .toContain('"google_subject"');

      expect(query)
        .toContain('FOR UPDATE');

      expect(
        tx.$queryRaw.mock.calls[0][1],
      ).toBe(
        identity.googleSubject,
      );
    });

    it('should recheck the account after acquiring the lock', async () => {
      await login();

      expect(tx.user.findUnique)
        .toHaveBeenCalledWith({
          where: {
            id: userId,
          },
          select: {
            id: true,
            name: true,
            email: true,
            passwordHash: true,
            googleSubject: true,
            globalRole: true,
            status: true,
          },
        });

      expect(
        tx.$queryRaw.mock.invocationCallOrder[0],
      ).toBeLessThan(
        tx.user.findUnique.mock.invocationCallOrder[0],
      );
    });

    it('should use the registered account name rather than the Google profile name', async () => {
      const result = await login();

      expect(result.response.user.name)
        .toBe('Registered Student Name');

      expect(result.response.user.name)
        .not.toBe(identity.name);
    });

    it('should store only the refresh hash and session metadata', async () => {
      const result = await login();

      const sessionId =
        result.refreshToken.split('.')[0];

      expect(tx.authSession.create)
        .toHaveBeenCalledWith({
          data: {
            id: sessionId,
            userId,
            refreshHash:
              tokenService.hashRefreshToken(
                result.refreshToken,
              ),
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

    it('should bind the access token to the created session', async () => {
      const result = await login();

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

    it('should preserve the approved refresh session lifetime', async () => {
      const result = await login();

      expect(result.refreshExpiresAt)
        .toEqual(expiresAt);
    });

    it('should exclude sensitive credentials from the JSON response', async () => {
      const result = await login();

      const json = JSON.stringify(
        result.response,
      );

      expect(result.response.user)
        .not.toHaveProperty(
          'googleSubject',
        );

      expect(result.response.user)
        .not.toHaveProperty(
          'passwordHash',
        );

      expect(json)
        .not.toContain(idToken);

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

    it('should create independent sessions for repeated Google logins', async () => {
      const first = await login();

      tx.$queryRaw
        .mockResolvedValueOnce([
          { id: userId },
        ])
        .mockResolvedValueOnce([
          { now: issuedAt },
        ]);

      const second = await login();

      expect(first.refreshToken)
        .not.toBe(second.refreshToken);

      expect(
        first.refreshToken.split('.')[0],
      ).not.toBe(
        second.refreshToken.split('.')[0],
      );

      expect(tx.authSession.create)
        .toHaveBeenCalledTimes(2);
    });
  });

  describe('Google identity verification failures', () => {
    it.each([
      'Invalid token',
      'Expired token',
      'Unverified email',
      'Incorrect audience',
      'Invalid signature',
    ])('should reject Google verification failure: %s', async (
      reason,
    ) => {
      verifyIdToken.mockRejectedValue(
        new UnauthorizedException(reason),
      );

      await expect(login())
        .rejects.toThrow(
          'Invalid Google credentials',
        );

      expect(transaction)
        .not.toHaveBeenCalled();
    });

    it('should reject unauthorized Google domains', async () => {
      verifyIdToken.mockRejectedValue(
        new ForbiddenException(
          'Unauthorized domain',
        ),
      );

      await expect(login())
        .rejects.toThrow(
          UnauthorizedException,
        );

      expect(transaction)
        .not.toHaveBeenCalled();
    });

    it('should propagate unexpected Google service failures', async () => {
      verifyIdToken.mockRejectedValue(
        new Error(
          'Google configuration unavailable',
        ),
      );

      await expect(login())
        .rejects.toThrow(
          'Google configuration unavailable',
        );

      expect(transaction)
        .not.toHaveBeenCalled();
    });

    it.each([
      { googleSubject: '' },
      { email: '' },
      { googleSubject: 'subject\u0000' },
      { email: 'student\u0000@example.com' },
      { googleSubject: 'subject\uD800' },
      { email: 'student\uD800@example.com' },
    ])('should reject unusable verified identity data', async (
      overrides,
    ) => {
      verifyIdToken.mockResolvedValue({
        ...identity,
        ...overrides,
      });

      await expect(login())
        .rejects.toThrow(
          UnauthorizedException,
        );

      expect(transaction)
        .not.toHaveBeenCalled();
    });
  });

  describe('Existing account eligibility', () => {
    it('should reject a Google account without an existing linked account', async () => {
      tx.$queryRaw.mockReset();

      tx.$queryRaw
        .mockResolvedValueOnce([]);

      await expect(login())
        .rejects.toThrow(
          'Invalid Google credentials',
        );

      expect(tx.user.findUnique)
        .not.toHaveBeenCalled();

      expect(tx.authSession.create)
        .not.toHaveBeenCalled();
    });

    it('should reject an account missing after the lock', async () => {
      tx.user.findUnique
        .mockResolvedValue(null);

      await expect(login())
        .rejects.toThrow(
          UnauthorizedException,
        );

      expect(tx.authSession.create)
        .not.toHaveBeenCalled();
    });

    it('should not link an account using matching email alone', async () => {
      tx.user.findUnique.mockResolvedValue(
        createAccount({
          googleSubject: null,
        }),
      );

      await expect(login())
        .rejects.toThrow(
          UnauthorizedException,
        );

      expect(tx.authSession.create)
        .not.toHaveBeenCalled();
    });

    it('should reject a different linked Google subject', async () => {
      tx.user.findUnique.mockResolvedValue(
        createAccount({
          googleSubject:
            'different-google-subject',
        }),
      );

      await expect(login())
        .rejects.toThrow(
          UnauthorizedException,
        );

      expect(tx.authSession.create)
        .not.toHaveBeenCalled();
    });

    it('should reject a changed account email', async () => {
      tx.user.findUnique.mockResolvedValue(
        createAccount({
          email: 'changed@inspiria.edu.in',
        }),
      );

      await expect(login())
        .rejects.toThrow(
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
    ])('should reject account status %s', async (
      status,
    ) => {
      tx.user.findUnique.mockResolvedValue(
        createAccount({
          status,
        }),
      );

      await expect(login())
        .rejects.toThrow(
          UnauthorizedException,
        );

      expect(tx.authSession.create)
        .not.toHaveBeenCalled();
    });

    it.each([
      'ADMIN',
      'LEADER',
      'UNKNOWN',
      '',
    ])('should reject unsupported global role %j', async (
      globalRole,
    ) => {
      tx.user.findUnique.mockResolvedValue(
        createAccount({
          globalRole,
        }),
      );

      await expect(login())
        .rejects.toThrow(
          UnauthorizedException,
        );

      expect(tx.authSession.create)
        .not.toHaveBeenCalled();
    });
  });

  describe('Transaction failure handling', () => {
    it('should abort session creation when the database clock is unavailable', async () => {
      tx.$queryRaw.mockReset();

      tx.$queryRaw
        .mockResolvedValueOnce([
          { id: userId },
        ])
        .mockResolvedValueOnce([]);

      await expect(login())
        .rejects.toThrow(
          'Unable to obtain database issuance time',
        );

      expect(tx.authSession.create)
        .not.toHaveBeenCalled();
    });

    it('should not issue credentials when session insertion fails', async () => {
      const signSpy = jest.spyOn(
        tokenService,
        'issueAccessToken',
      );

      tx.authSession.create.mockRejectedValue(
        new Error(
          'Database insertion failed',
        ),
      );

      await expect(login())
        .rejects.toThrow(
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

      await expect(login())
        .rejects.toThrow(
          'Token signing failed',
        );

      expect(transactionCompleted)
        .not.toHaveBeenCalled();
    });

    it('should not return credentials when the transaction commit fails', async () => {
      transaction.mockImplementationOnce(
        async (callback) => {
          await callback(tx);

          throw new Error(
            'Transaction commit failed',
          );
        },
      );

      await expect(login())
        .rejects.toThrow(
          'Transaction commit failed',
        );

      expect(transactionCompleted)
        .not.toHaveBeenCalled();
    });
  });
});
