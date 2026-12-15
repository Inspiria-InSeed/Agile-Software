/**
 * TEST GUIDE
 * Automated tests for google link.service. Covered suites: GoogleLinkService; Successful
 * account linking; Access token validation; Google identity verification. Arrange
 * inputs/mocks, execute the behavior and assert the expected result. These tests document
 * the existing contract; they do not change the application.
 */


import {
  UnauthorizedException,
  ForbiddenException,
  ConflictException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { jest } from '@jest/globals';
import { Prisma } from '../generated/prisma/client';
import type {
  PrismaService,
} from '../prisma/prisma.service';
import type {
  GoogleAuthService,
  GoogleUserIdentity,
} from './google-auth.service';
import {
  AccessTokenVerificationService,
} from './access-token-verification.service';
import {
  GoogleLinkService,
} from './google-link.service';
import { TokenService } from './token.service';

interface TestAccount {
  id: string;
  email: string;
  googleSubject: string | null;
  globalRole: string;
  status: string;
}

interface TestSession {
  id: string;
  userId: string;
  createdAt: Date;
  expiresAt: Date;
  revokedAt: Date | null;
}

describe('GoogleLinkService', () => {
  const originalEnv = process.env;

  const testSecret = 'ab'.repeat(32);

  const userId =
    '550e8400-e29b-41d4-a716-446655440000';

  const sessionId =
    '550e8400-e29b-41d4-a716-446655440001';

  const otherUserId =
    '550e8400-e29b-41d4-a716-446655440002';

  const tokenId =
    '550e8400-e29b-41d4-a716-446655440003';

  const idToken =
    'header.payload.signature';

  const email =
    'student@inspiria.edu.in';

  const googleIdentity: GoogleUserIdentity = {
    googleSubject: 'google-user-123',
    email,
    name: 'Google Profile Name',
  };

  const dayMs =
    24 * 60 * 60 * 1000;

  let now: Date;

  let authorization: string;

  let jwtService: JwtService;

  let service: GoogleLinkService;

  function createAccount(
    overrides: Partial<TestAccount> = {},
  ): TestAccount {
    return {
      id: userId,
      email,
      googleSubject: null,
      globalRole: 'STUDENT',
      status: 'ACTIVE',
      ...overrides,
    };
  }

  function createSession(
    overrides: Partial<TestSession> = {},
  ): TestSession {
    return {
      id: sessionId,
      userId,
      createdAt: new Date(
        now.getTime() - 60_000,
      ),
      expiresAt: new Date(
        now.getTime() + 6 * dayMs,
      ),
      revokedAt: null,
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

      update: jest.fn<
        (
          args: unknown,
        ) => Promise<{ id: string }>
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

  function mockSessionQueries(
    session: TestSession | null =
      createSession(),
    databaseTime: Date = now,
  ): void {
    tx.$queryRaw.mockReset();

    tx.$queryRaw
      .mockResolvedValueOnce([
        { id: userId },
      ])
      .mockResolvedValueOnce(
        session ? [session] : [],
      )
      .mockResolvedValueOnce([
        { now: databaseTime },
      ]);
  }

  beforeEach(async () => {
    process.env = {
      ...originalEnv,
      JWT_SECRET: testSecret,
      JWT_EXPIRES_IN: '15m',
    };

    jest.resetAllMocks();

    now = new Date(
      Math.floor(Date.now() / 1000) *
      1000,
    );

    jwtService = new JwtService();

    const tokenService =
      new TokenService(jwtService);

    const access =
      await tokenService.issueAccessToken(
        userId,
        sessionId,
        createSession().expiresAt,
        now,
      );

    authorization =
      `Bearer ${access.accessToken}`;

    const accessVerification =
      new AccessTokenVerificationService(
        jwtService,
      );

    service = new GoogleLinkService(
      prisma,
      accessVerification,
      googleAuthService,
    );

    verifyIdToken.mockResolvedValue(
      googleIdentity,
    );

    tx.user.findUnique.mockResolvedValue(
      createAccount(),
    );

    tx.user.update.mockResolvedValue({
      id: userId,
    });

    mockSessionQueries();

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

  function link() {
    return service.link(
      authorization,
      { idToken },
    );
  }

  async function signCustomToken(
    overrides: Record<string, unknown> = {},
    options: {
      secret?: Buffer;
      algorithm?: 'HS256' | 'HS512';
      issuer?: string;
      audience?: string;
    } = {},
  ): Promise<string> {
    const timestamp =
      Math.floor(now.getTime() / 1000);

    const payload: Record<string, unknown> = {
      sub: userId,
      sid: sessionId,
      jti: tokenId,
      tokenUse: 'access',
      iat: timestamp,
      exp: timestamp + 900,
      ...overrides,
    };

    for (const key of Object.keys(payload)) {
      if (payload[key] === undefined) {
        delete payload[key];
      }
    }

    const token =
      await jwtService.signAsync(
        payload,
        {
          secret: Buffer.from(
            testSecret,
            'hex',
          ),
          algorithm: 'HS256',
          issuer: 'inseed-agile-api',
          audience: 'inseed-agile',
          ...options,
        },
      );

    return `Bearer ${token}`;
  }

  describe('Successful account linking', () => {
    it('should link an active Student account', async () => {
      await expect(link())
        .resolves.toEqual({
          googleLinked: true,
        });

      expect(tx.user.update)
        .toHaveBeenCalledTimes(1);
    });

    it('should link an active Teacher account', async () => {
      const teacherEmail =
        'teacher@inspiria.edu.in';

      tx.user.findUnique.mockResolvedValue(
        createAccount({
          email: teacherEmail,
          globalRole: 'TEACHER',
        }),
      );

      verifyIdToken.mockResolvedValue({
        ...googleIdentity,
        email: teacherEmail,
      });

      await expect(link())
        .resolves.toEqual({
          googleLinked: true,
        });
    });

    it('should modify only the Google subject', async () => {
      await link();

      expect(tx.user.update)
        .toHaveBeenCalledWith({
          where: {
            id: userId,
          },
          data: {
            googleSubject:
              googleIdentity.googleSubject,
          },
          select: {
            id: true,
          },
        });
    });

    it('should not require password re-verification', async () => {
      await expect(
        service.link(
          authorization,
          { idToken },
        ),
      ).resolves.toEqual({
        googleLinked: true,
      });
    });

    it('should treat repeated linking of the same Google identity as successful', async () => {
      tx.user.findUnique.mockResolvedValue(
        createAccount({
          googleSubject:
            googleIdentity.googleSubject,
        }),
      );

      await expect(link())
        .resolves.toEqual({
          googleLinked: true,
        });

      expect(tx.user.update)
        .not.toHaveBeenCalled();
    });

    it('should return only the safe linking response', async () => {
      const response = await link();

      expect(Object.keys(response))
        .toEqual(['googleLinked']);

      expect(JSON.stringify(response))
        .not.toContain(
          googleIdentity.googleSubject,
        );
    });

    it('should verify Google before opening the database transaction', async () => {
      await link();

      expect(verifyIdToken)
        .toHaveBeenCalledWith(idToken);

      expect(
        verifyIdToken.mock.invocationCallOrder[0],
      ).toBeLessThan(
        transaction.mock.invocationCallOrder[0],
      );
    });

    it('should lock both the account and its session', async () => {
      await link();

      const userQuery =
        tx.$queryRaw.mock.calls[0][0]
          .join('');

      const sessionQuery =
        tx.$queryRaw.mock.calls[1][0]
          .join('');

      expect(userQuery)
        .toContain('FOR UPDATE');

      expect(sessionQuery)
        .toContain('FOR UPDATE');

      expect(
        tx.$queryRaw.mock.calls[0][1],
      ).toBe(userId);

      expect(
        tx.$queryRaw.mock.calls[1][1],
      ).toBe(sessionId);

      expect(
        tx.$queryRaw.mock.calls[1][2],
      ).toBe(userId);
    });

    it('should verify database time after acquiring both locks', async () => {
      await link();

      expect(
        tx.$queryRaw.mock.calls[2][0]
          .join(''),
      ).toContain(
        'clock_timestamp()',
      );

      expect(
        tx.$queryRaw.mock.invocationCallOrder[2],
      ).toBeLessThan(
        tx.user.update.mock.invocationCallOrder[0],
      );
    });

    it('should use a bounded transaction', async () => {
      await link();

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

    it('should return success after transaction completion', async () => {
      await link();

      expect(transactionCompleted)
        .toHaveBeenCalledTimes(1);
    });
  });

  describe('Access token validation', () => {
    it.each([
      undefined,
      '',
      'Bearer',
      'Basic abc',
      'Bearer invalid-token',
      'Bearer header.payload.signature\n',
      'Bearer header.payload.signature extra',
      `Bearer ${'a'.repeat(4097)}`,
    ])('should reject invalid authorization input', async (
      header,
    ) => {
      await expect(
        service.link(header, { idToken }),
      ).rejects.toThrow(
        UnauthorizedException,
      );

      expect(verifyIdToken)
        .not.toHaveBeenCalled();

      expect(transaction)
        .not.toHaveBeenCalled();
    });

    it('should reject an expired access token', async () => {
      const timestamp =
        Math.floor(now.getTime() / 1000);

      authorization =
        await signCustomToken({
          iat: timestamp - 901,
          exp: timestamp - 1,
        });

      await expect(link())
        .rejects.toThrow(
          UnauthorizedException,
        );

      expect(verifyIdToken)
        .not.toHaveBeenCalled();
    });

    it('should reject a token signed with a different key', async () => {
      authorization =
        await signCustomToken(
          {},
          {
            secret: Buffer.from(
              'cd'.repeat(32),
              'hex',
            ),
          },
        );

      await expect(link())
        .rejects.toThrow(
          UnauthorizedException,
        );

      expect(transaction)
        .not.toHaveBeenCalled();
    });

    it('should reject a different signing algorithm', async () => {
      authorization =
        await signCustomToken(
          {},
          { algorithm: 'HS512' },
        );

      await expect(link())
        .rejects.toThrow(
          UnauthorizedException,
        );
    });

    it('should reject an incorrect token issuer', async () => {
      authorization =
        await signCustomToken(
          {},
          { issuer: 'other-api' },
        );

      await expect(link())
        .rejects.toThrow(
          UnauthorizedException,
        );
    });

    it('should reject an incorrect token audience', async () => {
      authorization =
        await signCustomToken(
          {},
          { audience: 'other-application' },
        );

      await expect(link())
        .rejects.toThrow(
          UnauthorizedException,
        );
    });

    it.each([
      { sub: 'invalid-user-id' },
      { sid: 'invalid-session-id' },
      { jti: 'invalid-token-id' },
      { sid: undefined },
      { jti: undefined },
      { tokenUse: 'refresh' },
      { tokenUse: undefined },
      { exp: undefined },
    ])('should reject invalid access token claims', async (
      overrides,
    ) => {
      authorization =
        await signCustomToken(
          overrides,
        );

      await expect(link())
        .rejects.toThrow(
          UnauthorizedException,
        );

      expect(verifyIdToken)
        .not.toHaveBeenCalled();

      expect(transaction)
        .not.toHaveBeenCalled();
    });

    it('should reject a token exceeding the approved access lifetime', async () => {
      authorization =
        await signCustomToken({
          exp:
            Math.floor(
              now.getTime() / 1000,
            ) + 901,
        });

      await expect(link())
        .rejects.toThrow(
          UnauthorizedException,
        );
    });
  });

  describe('Google identity verification', () => {
    it('should reject an invalid Google token', async () => {
      verifyIdToken.mockRejectedValue(
        new UnauthorizedException(
          'Invalid Google token',
        ),
      );

      await expect(link())
        .rejects.toThrow(
          'Invalid Google credentials',
        );

      expect(transaction)
        .not.toHaveBeenCalled();
    });

    it('should reject unauthorized Google accounts', async () => {
      verifyIdToken.mockRejectedValue(
        new ForbiddenException(
          'Unauthorized Google domain',
        ),
      );

      await expect(link())
        .rejects.toThrow(
          UnauthorizedException,
        );

      expect(transaction)
        .not.toHaveBeenCalled();
    });

    it('should propagate unexpected Google configuration errors', async () => {
      verifyIdToken.mockRejectedValue(
        new Error(
          'Google configuration unavailable',
        ),
      );

      await expect(link())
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
      { googleSubject: 'subject\uD800' },
      { email: 'user\u0000@example.com' },
      { email: 'user\uD800@example.com' },
    ])('should reject unusable Google identity data', async (
      overrides,
    ) => {
      verifyIdToken.mockResolvedValue({
        ...googleIdentity,
        ...overrides,
      });

      await expect(link())
        .rejects.toThrow(
          UnauthorizedException,
        );

      expect(transaction)
        .not.toHaveBeenCalled();
    });

    it('should reject a Google email that does not match the account', async () => {
      verifyIdToken.mockResolvedValue({
        ...googleIdentity,
        email: 'other@inspiria.edu.in',
      });

      await expect(link())
        .rejects.toThrow(
          ForbiddenException,
        );

      expect(tx.user.update)
        .not.toHaveBeenCalled();
    });
  });

  describe('Account eligibility', () => {
    it('should reject a deleted account', async () => {
      tx.$queryRaw.mockReset();

      tx.$queryRaw
        .mockResolvedValueOnce([]);

      await expect(link())
        .rejects.toThrow(
          UnauthorizedException,
        );

      expect(tx.user.update)
        .not.toHaveBeenCalled();
    });

    it('should reject an account missing after locking', async () => {
      tx.user.findUnique
        .mockResolvedValue(null);

      await expect(link())
        .rejects.toThrow(
          UnauthorizedException,
        );

      expect(tx.user.update)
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
        createAccount({ status }),
      );

      await expect(link())
        .rejects.toThrow(
          UnauthorizedException,
        );

      expect(tx.user.update)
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
        createAccount({ globalRole }),
      );

      await expect(link())
        .rejects.toThrow(
          UnauthorizedException,
        );

      expect(tx.user.update)
        .not.toHaveBeenCalled();
    });

    it('should reject replacement of an existing Google link', async () => {
      tx.user.findUnique.mockResolvedValue(
        createAccount({
          googleSubject:
            'existing-google-account',
        }),
      );

      await expect(link())
        .rejects.toThrow(
          ConflictException,
        );

      expect(tx.user.update)
        .not.toHaveBeenCalled();
    });

    it('should reject a Google identity linked to another account', async () => {
      tx.user.update.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError(
          'Unique constraint failed',
          {
            code: 'P2002',
            clientVersion: '7.10.1',
          },
        ),
      );

      await expect(link())
        .rejects.toThrow(
          ConflictException,
        );

      expect(transactionCompleted)
        .not.toHaveBeenCalled();
    });
  });

  describe('Authentication session validation', () => {
    it('should reject a missing authentication session', async () => {
      mockSessionQueries(null);

      await expect(link())
        .rejects.toThrow(
          UnauthorizedException,
        );

      expect(tx.user.update)
        .not.toHaveBeenCalled();
    });

    it('should reject a session belonging to another account', async () => {
      mockSessionQueries(
        createSession({
          userId: otherUserId,
        }),
      );

      await expect(link())
        .rejects.toThrow(
          UnauthorizedException,
        );

      expect(tx.user.update)
        .not.toHaveBeenCalled();
    });

    it('should reject a mismatched session identifier', async () => {
      mockSessionQueries(
        createSession({
          id: otherUserId,
        }),
      );

      await expect(link())
        .rejects.toThrow(
          UnauthorizedException,
        );

      expect(tx.user.update)
        .not.toHaveBeenCalled();
    });

    it('should reject a revoked session', async () => {
      mockSessionQueries(
        createSession({
          revokedAt: now,
        }),
      );

      await expect(link())
        .rejects.toThrow(
          UnauthorizedException,
        );

      expect(tx.user.update)
        .not.toHaveBeenCalled();
    });

    it('should reject an expired session', async () => {
      mockSessionQueries(
        createSession({
          expiresAt: new Date(
            now.getTime() - 1000,
          ),
        }),
      );

      await expect(link())
        .rejects.toThrow(
          UnauthorizedException,
        );

      expect(tx.user.update)
        .not.toHaveBeenCalled();
    });

    it('should reject a session at its expiration boundary', async () => {
      mockSessionQueries(
        createSession({
          expiresAt: now,
        }),
      );

      await expect(link())
        .rejects.toThrow(
          UnauthorizedException,
        );
    });

    it('should reject a session beyond the maximum lifetime', async () => {
      mockSessionQueries(
        createSession({
          createdAt: new Date(
            now.getTime() - 30 * dayMs,
          ),
        }),
      );

      await expect(link())
        .rejects.toThrow(
          UnauthorizedException,
        );

      expect(tx.user.update)
        .not.toHaveBeenCalled();
    });

    it('should reject an access token that expires during Google verification', async () => {
      mockSessionQueries(
        createSession(),
        new Date(
          now.getTime() + 900_000,
        ),
      );

      await expect(link())
        .rejects.toThrow(
          UnauthorizedException,
        );

      expect(tx.user.update)
        .not.toHaveBeenCalled();
    });

    it('should reject a token issued before session creation', async () => {
      const timestamp =
        Math.floor(now.getTime() / 1000);

      authorization =
        await signCustomToken({
          iat: timestamp - 120,
          exp: timestamp + 780,
        });

      await expect(link())
        .rejects.toThrow(
          UnauthorizedException,
        );

      expect(tx.user.update)
        .not.toHaveBeenCalled();
    });

    it('should reject a future token issuance timestamp', async () => {
      const timestamp =
        Math.floor(now.getTime() / 1000);

      authorization =
        await signCustomToken({
          iat: timestamp + 60,
          exp: timestamp + 960,
        });

      await expect(link())
        .rejects.toThrow(
          UnauthorizedException,
        );

      expect(tx.user.update)
        .not.toHaveBeenCalled();
    });

    it('should revalidate the session even for an existing identical Google link', async () => {
      tx.user.findUnique.mockResolvedValue(
        createAccount({
          googleSubject:
            googleIdentity.googleSubject,
        }),
      );

      mockSessionQueries(
        createSession({
          revokedAt: now,
        }),
      );

      await expect(link())
        .rejects.toThrow(
          UnauthorizedException,
        );
    });
  });

  describe('Database failure handling', () => {
    it('should reject an unavailable database clock', async () => {
      tx.$queryRaw.mockReset();

      tx.$queryRaw
        .mockResolvedValueOnce([
          { id: userId },
        ])
        .mockResolvedValueOnce([
          createSession(),
        ])
        .mockResolvedValueOnce([]);

      await expect(link())
        .rejects.toThrow(
          'Unable to obtain database verification time',
        );

      expect(tx.user.update)
        .not.toHaveBeenCalled();
    });

    it('should reject an invalid database timestamp', async () => {
      mockSessionQueries(
        createSession(),
        new Date(NaN),
      );

      await expect(link())
        .rejects.toThrow(
          'Unable to obtain database verification time',
        );

      expect(tx.user.update)
        .not.toHaveBeenCalled();
    });

    it('should propagate unexpected database failures', async () => {
      tx.user.update.mockRejectedValue(
        new Error(
          'Database update failed',
        ),
      );

      await expect(link())
        .rejects.toThrow(
          'Database update failed',
        );

      expect(transactionCompleted)
        .not.toHaveBeenCalled();
    });

    it('should not report successful linking when transaction commit fails', async () => {
      transaction.mockImplementationOnce(
        async (callback) => {
          await callback(tx);

          throw new Error(
            'Transaction commit failed',
          );
        },
      );

      await expect(link())
        .rejects.toThrow(
          'Transaction commit failed',
        );

      expect(transactionCompleted)
        .not.toHaveBeenCalled();
    });
  });
});
