/**
 * TEST GUIDE
 * Automated tests for auth security. Covered suites: Authentication security;
 * Authentication IP guard; Password login protection; Google login protection. Arrange
 * inputs/mocks, execute the behavior and assert the expected result. These tests document
 * the existing contract; they do not change the application.
 */


import {
  ForbiddenException,
  UnauthorizedException,
  ServiceUnavailableException,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import type {
  ExecutionContext,
} from '@nestjs/common';
import { jest } from '@jest/globals';
import type {
  PrismaService,
} from '../prisma/prisma.service';
import {
  AuthRateLimitGuard,
} from './auth-rate-limit.guard';
import type {
  AuthRateLimitService,
} from './auth-rate-limit.service';
import type {
  PasswordAuthService,
  VerifiedPasswordIdentity,
} from './password-auth.service';
import type {
  SessionService,
  CreatedLoginSession,
} from './session.service';
import type {
  GoogleAuthService,
  GoogleUserIdentity,
} from './google-auth.service';
import type {
  GoogleLinkService,
  GoogleLinkResponse,
} from './google-link.service';
import type {
  AccessTokenVerificationService,
  VerifiedAccessIdentity,
} from './access-token-verification.service';
import {
  AuthRateCleanupService,
} from './auth-rate-cleanup.service';
import { LoginService } from './login.service';

describe('Authentication security', () => {
  const userId =
    '550e8400-e29b-41d4-a716-446655440000';

  const sessionId =
    '550e8400-e29b-41d4-a716-446655440001';

  const email =
    'student@inspiria.edu.in';

  const passwordDto = {
    email,
    password: 'TestPassword123!',
  };

  const googleDto = {
    idToken: 'header.payload.signature',
  };

  const authorization =
    'Bearer test-access-token';

  const passwordIdentity:
    VerifiedPasswordIdentity = {
    userId,
    email,
    credentialFingerprint:
      'a'.repeat(64),
  };

  const googleIdentity:
    GoogleUserIdentity = {
    googleSubject:
      'google-user-123',
    email,
    name: 'Google Profile',
  };

  const accessIdentity:
    VerifiedAccessIdentity = {
    userId,
    sessionId,
    issuedAt: 1000,
    expiresAt: 1900,
  };

  const sessionResult:
    CreatedLoginSession = {
    response: {
      accessToken:
        'test-access-token',
      tokenType: 'Bearer',
      expiresIn: 900,
      user: {
        id: userId,
        name: 'Test Student',
        email,
        globalRole: 'STUDENT',
        status: 'ACTIVE',
      },
    },
    refreshToken:
      'test-refresh-token',
    refreshExpiresAt:
      new Date(Date.now() + 604800000),
  };

  const rateLimit = {
    reserveIp: jest.fn<
      (ip: string) => Promise<void>
    >(),

    reservePasswordLogin: jest.fn<
      (email: string) => Promise<void>
    >(),

    reserveGoogleLogin: jest.fn<
      (subject: string) => Promise<void>
    >(),

    reserveGoogleLink: jest.fn<
      (userId: string) => Promise<void>
    >(),
  };

  const passwordAuth = {
    authenticate: jest.fn<
      (
        dto: typeof passwordDto,
      ) => Promise<VerifiedPasswordIdentity>
    >(),
  };

  const sessions = {
    createPasswordSession: jest.fn<
      (
        identity: VerifiedPasswordIdentity,
      ) => Promise<CreatedLoginSession>
    >(),

    createGoogleSession: jest.fn<
      (
        identity: GoogleUserIdentity,
      ) => Promise<CreatedLoginSession>
    >(),
  };

  const googleAuth = {
    verifyIdToken: jest.fn<
      (
        token: string,
      ) => Promise<GoogleUserIdentity>
    >(),
  };

  const googleLink = {
    link: jest.fn<
      (
        authorization: string | undefined,
        dto: typeof googleDto,
      ) => Promise<GoogleLinkResponse>
    >(),
  };

  const accessVerification = {
    verifyAuthorization: jest.fn<
      (
        authorization: string | undefined,
      ) => Promise<VerifiedAccessIdentity>
    >(),
  };

  const executeRaw = jest.fn<
    (
      query: TemplateStringsArray,
      ...values: unknown[]
    ) => Promise<number>
  >();

  let guard: AuthRateLimitGuard;
  let loginService: LoginService;
  let cleanupService: AuthRateCleanupService;

  function makeContext(
    ip: string | undefined,
    forwardedFor?: string,
  ): ExecutionContext {
    return {
      switchToHttp: () => ({
        getRequest: () => ({
          socket: {
            remoteAddress: ip,
          },
          headers: {
            'x-forwarded-for':
              forwardedFor,
          },
        }),
      }),
    } as unknown as ExecutionContext;
  }

  function rateLimitError() {
    return new HttpException(
      'Too many authentication requests',
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }

  beforeEach(() => {
    jest.resetAllMocks();

    rateLimit.reserveIp
      .mockResolvedValue(undefined);

    rateLimit.reservePasswordLogin
      .mockResolvedValue(undefined);

    rateLimit.reserveGoogleLogin
      .mockResolvedValue(undefined);

    rateLimit.reserveGoogleLink
      .mockResolvedValue(undefined);

    passwordAuth.authenticate
      .mockResolvedValue(
        passwordIdentity,
      );

    sessions.createPasswordSession
      .mockResolvedValue(
        sessionResult,
      );

    sessions.createGoogleSession
      .mockResolvedValue(
        sessionResult,
      );

    googleAuth.verifyIdToken
      .mockResolvedValue(
        googleIdentity,
      );

    googleLink.link
      .mockResolvedValue({
        googleLinked: true,
      });

    accessVerification.verifyAuthorization
      .mockResolvedValue(
        accessIdentity,
      );

    executeRaw.mockResolvedValue(10);

    guard = new AuthRateLimitGuard(
      rateLimit as unknown as AuthRateLimitService,
    );

    loginService = new LoginService(
      rateLimit as unknown as AuthRateLimitService,
      passwordAuth as unknown as PasswordAuthService,
      sessions as unknown as SessionService,
      googleAuth as unknown as GoogleAuthService,
      googleLink as unknown as GoogleLinkService,
      accessVerification as unknown as AccessTokenVerificationService,
    );

    cleanupService =
      new AuthRateCleanupService({
        $executeRaw: executeRaw,
      } as unknown as PrismaService);
  });

  describe('Authentication IP guard', () => {
    it('should reserve the actual socket IP', async () => {
      await expect(
        guard.canActivate(
          makeContext('127.0.0.1'),
        ),
      ).resolves.toBe(true);

      expect(rateLimit.reserveIp)
        .toHaveBeenCalledWith(
          '127.0.0.1',
        );
    });

    it('should ignore spoofed forwarded IP headers', async () => {
      await guard.canActivate(
        makeContext(
          '127.0.0.1',
          '8.8.8.8',
        ),
      );

      expect(rateLimit.reserveIp)
        .toHaveBeenCalledWith(
          '127.0.0.1',
        );
    });

    it('should normalize IPv4-mapped IPv6 addresses', async () => {
      await guard.canActivate(
        makeContext(
          '::ffff:127.0.0.1',
        ),
      );

      expect(rateLimit.reserveIp)
        .toHaveBeenCalledWith(
          '127.0.0.1',
        );
    });

    it('should normalize hexadecimal IPv4-mapped addresses', async () => {
      await guard.canActivate(
        makeContext(
          '::ffff:7f00:1',
        ),
      );

      expect(rateLimit.reserveIp)
        .toHaveBeenCalledWith(
          '127.0.0.1',
        );
    });

    it('should canonicalize IPv6 addresses', async () => {
      await guard.canActivate(
        makeContext(
          '2001:0DB8:0000:0000:0000:0000:0000:0001',
        ),
      );

      expect(rateLimit.reserveIp)
        .toHaveBeenCalledWith(
          '2001:db8::1',
        );
    });

    it.each([
      undefined,
      '',
      'invalid-ip',
      '999.0.0.1',
    ])('should reject invalid socket addresses', async (
      ip,
    ) => {
      await expect(
        guard.canActivate(
          makeContext(ip),
        ),
      ).rejects.toThrow(
        ServiceUnavailableException,
      );

      expect(rateLimit.reserveIp)
        .not.toHaveBeenCalled();
    });

    it('should propagate IP rate-limit rejection', async () => {
      rateLimit.reserveIp
        .mockRejectedValue(
          rateLimitError(),
        );

      await expect(
        guard.canActivate(
          makeContext('127.0.0.1'),
        ),
      ).rejects.toMatchObject({
        status: 429,
      });
    });

    it('should fail closed when rate-limit storage is unavailable', async () => {
      rateLimit.reserveIp
        .mockRejectedValue(
          new Error('Database unavailable'),
        );

      await expect(
        guard.canActivate(
          makeContext('127.0.0.1'),
        ),
      ).rejects.toThrow(
        'Database unavailable',
      );
    });
  });

  describe('Password login protection', () => {
    it('should reserve the password attempt before authentication', async () => {
      await expect(
        loginService.loginWithPassword(
          passwordDto,
        ),
      ).resolves.toEqual(
        sessionResult,
      );

      expect(
        rateLimit.reservePasswordLogin
          .mock.invocationCallOrder[0],
      ).toBeLessThan(
        passwordAuth.authenticate
          .mock.invocationCallOrder[0],
      );

      expect(
        sessions.createPasswordSession,
      ).toHaveBeenCalledWith(
        passwordIdentity,
      );
    });

    it('should block password verification when rate limited', async () => {
      rateLimit.reservePasswordLogin
        .mockRejectedValue(
          rateLimitError(),
        );

      await expect(
        loginService.loginWithPassword(
          passwordDto,
        ),
      ).rejects.toMatchObject({
        status: 429,
      });

      expect(passwordAuth.authenticate)
        .not.toHaveBeenCalled();

      expect(sessions.createPasswordSession)
        .not.toHaveBeenCalled();
    });

    it('should reserve unsuccessful password attempts', async () => {
      passwordAuth.authenticate
        .mockRejectedValue(
          new UnauthorizedException(
            'Invalid email or password',
          ),
        );

      await expect(
        loginService.loginWithPassword(
          passwordDto,
        ),
      ).rejects.toThrow(
        UnauthorizedException,
      );

      expect(
        rateLimit.reservePasswordLogin,
      ).toHaveBeenCalledTimes(1);

      expect(sessions.createPasswordSession)
        .not.toHaveBeenCalled();
    });

    it('should stop login on rate-limit database failure', async () => {
      rateLimit.reservePasswordLogin
        .mockRejectedValue(
          new Error('Database unavailable'),
        );

      await expect(
        loginService.loginWithPassword(
          passwordDto,
        ),
      ).rejects.toThrow(
        'Database unavailable',
      );

      expect(passwordAuth.authenticate)
        .not.toHaveBeenCalled();
    });
  });

  describe('Google login protection', () => {
    it('should reserve only the verified Google subject', async () => {
      await expect(
        loginService.loginWithGoogle(
          googleDto,
        ),
      ).resolves.toEqual(
        sessionResult,
      );

      expect(
        rateLimit.reserveGoogleLogin,
      ).toHaveBeenCalledWith(
        googleIdentity.googleSubject,
      );

      expect(
        googleAuth.verifyIdToken
          .mock.invocationCallOrder[0],
      ).toBeLessThan(
        rateLimit.reserveGoogleLogin
          .mock.invocationCallOrder[0],
      );

      expect(
        rateLimit.reserveGoogleLogin
          .mock.invocationCallOrder[0],
      ).toBeLessThan(
        sessions.createGoogleSession
          .mock.invocationCallOrder[0],
      );
    });

    it.each([
      new UnauthorizedException(),
      new ForbiddenException(),
    ])('should reject unauthorized Google identities', async (
      error,
    ) => {
      googleAuth.verifyIdToken
        .mockRejectedValue(error);

      await expect(
        loginService.loginWithGoogle(
          googleDto,
        ),
      ).rejects.toThrow(
        'Invalid Google credentials',
      );

      expect(rateLimit.reserveGoogleLogin)
        .not.toHaveBeenCalled();

      expect(sessions.createGoogleSession)
        .not.toHaveBeenCalled();
    });

    it.each([
      { googleSubject: '' },
      { email: '' },
      { googleSubject: 'subject\u0000' },
      { email: 'user\uD800@example.com' },
    ])('should reject unusable Google identity data', async (
      overrides,
    ) => {
      googleAuth.verifyIdToken
        .mockResolvedValue({
          ...googleIdentity,
          ...overrides,
        });

      await expect(
        loginService.loginWithGoogle(
          googleDto,
        ),
      ).rejects.toThrow(
        UnauthorizedException,
      );

      expect(rateLimit.reserveGoogleLogin)
        .not.toHaveBeenCalled();

      expect(sessions.createGoogleSession)
        .not.toHaveBeenCalled();
    });

    it('should prevent session creation when Google login is rate limited', async () => {
      rateLimit.reserveGoogleLogin
        .mockRejectedValue(
          rateLimitError(),
        );

      await expect(
        loginService.loginWithGoogle(
          googleDto,
        ),
      ).rejects.toMatchObject({
        status: 429,
      });

      expect(sessions.createGoogleSession)
        .not.toHaveBeenCalled();
    });

    it('should preserve the attempt when session creation rejects the account', async () => {
      sessions.createGoogleSession
        .mockRejectedValue(
          new UnauthorizedException(),
        );

      await expect(
        loginService.loginWithGoogle(
          googleDto,
        ),
      ).rejects.toThrow(
        UnauthorizedException,
      );

      expect(rateLimit.reserveGoogleLogin)
        .toHaveBeenCalledTimes(1);
    });

    it('should propagate unexpected Google configuration errors', async () => {
      googleAuth.verifyIdToken
        .mockRejectedValue(
          new Error('Google configuration unavailable'),
        );

      await expect(
        loginService.loginWithGoogle(
          googleDto,
        ),
      ).rejects.toThrow(
        'Google configuration unavailable',
      );

      expect(rateLimit.reserveGoogleLogin)
        .not.toHaveBeenCalled();
    });
  });

  describe('Google linking protection', () => {
    it('should reserve linking using the authenticated user ID', async () => {
      await expect(
        loginService.linkGoogleAccount(
          authorization,
          googleDto,
        ),
      ).resolves.toEqual({
        googleLinked: true,
      });

      expect(rateLimit.reserveGoogleLink)
        .toHaveBeenCalledWith(userId);

      expect(googleLink.link)
        .toHaveBeenCalledWith(
          authorization,
          googleDto,
        );

      expect(
        accessVerification.verifyAuthorization
          .mock.invocationCallOrder[0],
      ).toBeLessThan(
        rateLimit.reserveGoogleLink
          .mock.invocationCallOrder[0],
      );

      expect(
        rateLimit.reserveGoogleLink
          .mock.invocationCallOrder[0],
      ).toBeLessThan(
        googleLink.link
          .mock.invocationCallOrder[0],
      );
    });

    it('should reject invalid access credentials before reserving a user attempt', async () => {
      accessVerification.verifyAuthorization
        .mockRejectedValue(
          new UnauthorizedException(),
        );

      await expect(
        loginService.linkGoogleAccount(
          undefined,
          googleDto,
        ),
      ).rejects.toThrow(
        UnauthorizedException,
      );

      expect(rateLimit.reserveGoogleLink)
        .not.toHaveBeenCalled();

      expect(googleLink.link)
        .not.toHaveBeenCalled();
    });

    it('should block account linking when rate limited', async () => {
      rateLimit.reserveGoogleLink
        .mockRejectedValue(
          rateLimitError(),
        );

      await expect(
        loginService.linkGoogleAccount(
          authorization,
          googleDto,
        ),
      ).rejects.toMatchObject({
        status: 429,
      });

      expect(googleLink.link)
        .not.toHaveBeenCalled();
    });

    it('should count unsuccessful linking attempts', async () => {
      googleLink.link
        .mockRejectedValue(
          new ForbiddenException(),
        );

      await expect(
        loginService.linkGoogleAccount(
          authorization,
          googleDto,
        ),
      ).rejects.toThrow(
        ForbiddenException,
      );

      expect(rateLimit.reserveGoogleLink)
        .toHaveBeenCalledTimes(1);
    });
  });

  describe('Expired rate-event cleanup', () => {
    it('should return the number of removed events', async () => {
      await expect(
        cleanupService.cleanupExpiredEvents(),
      ).resolves.toBe(10);
    });

    it('should use the approved retention and batch size', async () => {
      await cleanupService.cleanupExpiredEvents();

      expect(executeRaw)
        .toHaveBeenCalledWith(
          expect.any(Array),
          86_400_000,
          1000,
        );
    });

    it('should delete only expired authentication rate events', async () => {
      await cleanupService.cleanupExpiredEvents();

      const sql =
        executeRaw.mock.calls[0][0]
          .join('');

      expect(sql)
        .toContain('"auth_rate_events"');

      expect(sql)
        .toContain('clock_timestamp()');

      expect(sql)
        .toContain('"occurred_at" <=');

      expect(sql)
        .not.toContain(
          'registration_rate_events',
        );
    });

    it('should support concurrent cleanup workers', async () => {
      await cleanupService.cleanupExpiredEvents();

      const sql =
        executeRaw.mock.calls[0][0]
          .join('');

      expect(sql)
        .toContain(
          'FOR UPDATE SKIP LOCKED',
        );

      expect(sql)
        .toContain('LIMIT');
    });

    it('should handle an empty cleanup batch', async () => {
      executeRaw.mockResolvedValue(0);

      await expect(
        cleanupService.cleanupExpiredEvents(),
      ).resolves.toBe(0);
    });

    it('should propagate cleanup failures', async () => {
      executeRaw.mockRejectedValue(
        new Error('Cleanup failed'),
      );

      await expect(
        cleanupService.cleanupExpiredEvents(),
      ).rejects.toThrow(
        'Cleanup failed',
      );
    });
  });
});
