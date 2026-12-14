import {
  INestApplication,
  UnauthorizedException,
  ValidationPipe,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { jest } from '@jest/globals';
import request from 'supertest';
import cookieParser from 'cookie-parser';
import { AppModule } from '../app.module';
import { PrismaService } from '../prisma/prisma.service';
import {
  HttpExceptionFilter,
} from '../common/filters/http-exception.filter';
import { LoginService } from './login.service';
import { TokenService } from './token.service';
import {
  AuthRateLimitService,
} from './auth-rate-limit.service';
import type {
  CreatedLoginSession,
} from './session.service';

describe('Refresh and logout endpoints', () => {
  const originalEnv = process.env;

  const userId = '550e8400-e29b-41d4-a716-446655440000';
  const sessionId = '550e8400-e29b-41d4-a716-446655440001';

  // The token the browser currently holds in its cookie.
  const oldRefreshToken = `${sessionId}.${'a'.repeat(64)}`;

  // What a successful refresh returns.
  const rotated: CreatedLoginSession = {
    response: {
      accessToken: 'new-access-token',
      tokenType: 'Bearer',
      expiresIn: 900,
      user: {
        id: userId,
        name: 'Test Student',
        email: 'student@inspiria.edu.in',
        globalRole: 'STUDENT',
        status: 'ACTIVE',
      },
    },
    refreshToken: `${sessionId}.${'b'.repeat(64)}`,
    refreshExpiresAt: new Date(Date.now() + 604800000),
  };

  // Fake LoginService: the session logic is tested elsewhere.
  const login = {
    refresh: jest.fn<LoginService['refresh']>(),
    logout: jest.fn<LoginService['logout']>(),
    logoutAll: jest.fn<LoginService['logoutAll']>(),
  };

  const rateLimit = {
    reserveIp: jest.fn<(ip: string) => Promise<void>>(),
  };

  const prisma = {
    $queryRaw: jest.fn<(...args: unknown[]) => Promise<unknown[]>>(),
    $executeRaw: jest.fn<(...args: unknown[]) => Promise<number>>(),
  };

  let app: INestApplication;

  
  // A real access token for userId's session.
  let accessToken: string;

  beforeAll(async () => {
    process.env = {
      ...originalEnv,
      NODE_ENV: 'development',
      LOGIN_ENABLED: 'true',
      REGISTRATION_ENABLED: 'false',
      PORT: '3000',
      CORS_ORIGINS: 'http://localhost:5173',
      JWT_SECRET: 'ab'.repeat(32),
      JWT_EXPIRES_IN: '15m',
      AUTH_RATE_LIMIT_SECRET: 'cd'.repeat(32),
      REGISTRATION_OTP_SECRET: 'ef'.repeat(32),
      REGISTRATION_RATE_LIMIT_SECRET: '12'.repeat(32),
    };

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule.forRoot()],
    })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .overrideProvider(LoginService)
      .useValue(login)
      .overrideProvider(AuthRateLimitService)
      .useValue(rateLimit)
      .compile();

    app = moduleRef.createNestApplication();

    // main.ts is not used in tests, so repeat its setup here,
    // including cookie parsing.
    app.use(cookieParser());
    app.setGlobalPrefix('api');
    app.useGlobalFilters(new HttpExceptionFilter());
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );

    await app.init();
    
    // Issue a real access token, signed with the test JWT_SECRET.
    const tokenService = new TokenService(new JwtService());

    const issued = await tokenService.issueAccessToken(
      userId,
      sessionId,
      rotated.refreshExpiresAt,
    );

    accessToken = issued.accessToken;
  });

  beforeEach(() => {
    jest.resetAllMocks();

    rateLimit.reserveIp.mockResolvedValue(undefined);
    prisma.$queryRaw.mockResolvedValue([
      {
        id: userId,
        email: 'student@inspiria.edu.in',
        globalRole: 'STUDENT',
        status: 'ACTIVE',
      },
    ]);
    prisma.$executeRaw.mockResolvedValue(0);

    login.refresh.mockResolvedValue(rotated);
    login.logout.mockResolvedValue(undefined);
    login.logoutAll.mockResolvedValue(undefined);
  });

  afterAll(async () => {
    await app?.close();
    process.env = originalEnv;
  });

  // Checks that the response deletes the refresh_token cookie.
  function expectRefreshCookieCleared(
    cookies: string[] | undefined,
  ): void {
    expect(cookies).toHaveLength(1);
    expect(cookies?.[0]).toMatch(/^refresh_token=;/);
    expect(cookies?.[0]).toContain('Path=/api/auth');
    expect(cookies?.[0]).toContain(
      'Expires=Thu, 01 Jan 1970 00:00:00 GMT',
    );
    expect(cookies?.[0]).toContain('HttpOnly');
    expect(cookies?.[0]).toContain('SameSite=Strict');
  }

  describe('POST /api/auth/refresh', () => {
    it('should rotate using the refresh cookie and deliver the new token only in a cookie', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/auth/refresh')
        .set('Cookie', `refresh_token=${oldRefreshToken}`)
        .send({})
        .expect(200);

      // 1. The service receives the token from the cookie.
      expect(login.refresh).toHaveBeenCalledWith(oldRefreshToken);

      // 2. Same body as login; the refresh token is never in it.
      expect(response.body).toEqual(rotated.response);
      expect(response.body).not.toHaveProperty('refreshToken');

      // 3. The new token replaces the cookie, with login's settings.
      const cookies =
        response.headers['set-cookie'] as unknown as string[];

      expect(cookies).toHaveLength(1);
      expect(cookies[0]).toContain(
        `refresh_token=${rotated.refreshToken}`,
      );
      expect(cookies[0]).toContain('HttpOnly');
      expect(cookies[0]).toContain('SameSite=Strict');
      expect(cookies[0]).toContain('Path=/api/auth');
      expect(cookies[0]).toContain('Expires=');

      // 4. Token responses must never be cached.
      expect(response.headers['cache-control']).toBe('no-store');
    });

    it.each([
      ['an invalid, reused or expired cookie', `refresh_token=${oldRefreshToken}`],
      ['no cookie', undefined],
    ])(
      'should return 401 and clear the cookie for %s',
      async (_label, cookie) => {
        login.refresh.mockRejectedValue(
          new UnauthorizedException('Invalid or expired refresh session'),
        );

        let call = request(app.getHttpServer()).post('/api/auth/refresh');

        if (cookie) {
          call = call.set('Cookie', cookie);
        }

        const response = await call.send({}).expect(401);

        expect(response.body).toMatchObject({
          statusCode: 401,
          message: 'Invalid or expired refresh session',
        });

        expectRefreshCookieCleared(
          response.headers['set-cookie'] as unknown as string[] | undefined,
        );
      },
    );

    it('should keep the cookie when refresh fails for an unexpected reason', async () => {
      login.refresh.mockRejectedValue(new Error('database unavailable'));

      const response = await request(app.getHttpServer())
        .post('/api/auth/refresh')
        .set('Cookie', `refresh_token=${oldRefreshToken}`)
        .send({})
        .expect(500);

      expect(response.headers['set-cookie']).toBeUndefined();
    });
  });

  describe('POST /api/auth/logout', () => {
    it.each([
      ['a refresh cookie', `refresh_token=${oldRefreshToken}`, oldRefreshToken],
      ['no cookie', undefined, undefined],
    ])(
      'should return 204 and clear the cookie with %s',
      async (_label, cookie, expectedToken) => {
        let call = request(app.getHttpServer()).post('/api/auth/logout');

        if (cookie) {
          call = call.set('Cookie', cookie);
        }

        const response = await call.send({}).expect(204);

        // The service receives whatever the cookie held.
        expect(login.logout).toHaveBeenCalledWith(expectedToken);

        // 204 means an empty body.
        expect(response.text).toBe('');

        expectRefreshCookieCleared(
          response.headers['set-cookie'] as unknown as string[] | undefined,
        );
      },
    );

    it('should still clear the cookie if revoking fails unexpectedly', async () => {
      login.logout.mockRejectedValue(new Error('database unavailable'));

      const response = await request(app.getHttpServer())
        .post('/api/auth/logout')
        .set('Cookie', `refresh_token=${oldRefreshToken}`)
        .send({})
        .expect(500);

      // The browser is logged out even though the server failed.
      expectRefreshCookieCleared(
        response.headers['set-cookie'] as unknown as string[] | undefined,
      );
    });
  });

  describe('POST /api/auth/logout-all', () => {
    it('should revoke every session of the authenticated user and clear the cookie', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/auth/logout-all')
        .set('Authorization', `Bearer ${accessToken}`)
        .set('Cookie', `refresh_token=${oldRefreshToken}`)
        .send({})
        .expect(204);

      // The user ID comes from the verified access token.
      expect(login.logoutAll).toHaveBeenCalledWith(userId);

      expect(response.text).toBe('');

      expectRefreshCookieCleared(
        response.headers['set-cookie'] as unknown as string[] | undefined,
      );
    });

    it.each([
      ['no access token', undefined],
      ['an invalid access token', 'Bearer not-a-real-token'],
    ])(
      'should return 401 with %s and revoke nothing',
      async (_label, authorization) => {
        let call = request(app.getHttpServer()).post('/api/auth/logout-all');

        if (authorization) {
          call = call.set('Authorization', authorization);
        }

        await call.send({}).expect(401);

        expect(login.logoutAll).not.toHaveBeenCalled();
      },
    );
  });
});