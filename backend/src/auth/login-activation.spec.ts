import {
  HttpException,
  HttpStatus,
  INestApplication,
  ValidationPipe,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  DocumentBuilder,
  SwaggerModule,
} from '@nestjs/swagger';
import { JwtService } from '@nestjs/jwt';
import { jest } from '@jest/globals';
import request from 'supertest';
import { AppModule } from '../app.module';
import { PrismaService } from '../prisma/prisma.service';
import {
  HttpExceptionFilter,
} from '../common/filters/http-exception.filter';
import {
  isLoginEnabled,
  getLoginAllowedOrigins,
} from '../config/login-activation.config';
import { LoginService } from './login.service';
import { TokenService } from './token.service';
import {
  AuthRateLimitService,
} from './auth-rate-limit.service';
import type {
  CreatedLoginSession,
} from './session.service';

describe('Login activation and API', () => {
  const originalEnv = process.env;

  const userId =
    '550e8400-e29b-41d4-a716-446655440000';

  const sessionId =
    '550e8400-e29b-41d4-a716-446655440001';

  const passwordDto = {
    email: 'student@inspiria.edu.in',
    password: 'TestPassword123!',
  };

  const googleDto = {
    idToken: 'header.payload.signature',
  };

  const result: CreatedLoginSession = {
    response: {
      accessToken: 'test-access-token',
      tokenType: 'Bearer',
      expiresIn: 900,
      user: {
        id: userId,
        name: 'Test Student',
        email: passwordDto.email,
        globalRole: 'STUDENT',
        status: 'ACTIVE',
      },
    },
    refreshToken:
      `${sessionId}.${'a'.repeat(64)}`,
    refreshExpiresAt:
      new Date(Date.now() + 604800000),
  };

  const login = {
    loginWithPassword:
      jest.fn<LoginService['loginWithPassword']>(),
    loginWithGoogle:
      jest.fn<LoginService['loginWithGoogle']>(),
    linkGoogleAccount:
      jest.fn<LoginService['linkGoogleAccount']>(),
  };

  const rateLimit = {
    reserveIp:
      jest.fn<(ip: string) => Promise<void>>(),
  };

  const prisma = {
    $queryRaw: jest.fn<
      (...args: unknown[]) => Promise<unknown[]>
    >(),
    $executeRaw: jest.fn<
      (...args: unknown[]) => Promise<number>
    >(),
  };

  let app: INestApplication;

  let accessToken: string;

  beforeAll(async () => {
    process.env = {
      ...originalEnv,
      NODE_ENV: 'development',
      LOGIN_ENABLED: 'true',
      REGISTRATION_ENABLED: 'false',
      PORT: '3000',
      CORS_ORIGINS:
        'http://localhost:5173',
      JWT_SECRET:
        'ab'.repeat(32),
      JWT_EXPIRES_IN: '15m',
      AUTH_RATE_LIMIT_SECRET:
        'cd'.repeat(32),
      REGISTRATION_OTP_SECRET:
        'ef'.repeat(32),
      REGISTRATION_RATE_LIMIT_SECRET:
        '12'.repeat(32),
    };

    const moduleRef =
      await Test.createTestingModule({
        imports: [
          AppModule.forRoot(),
        ],
      })
        .overrideProvider(PrismaService)
         .useValue(prisma)
      .overrideProvider(LoginService)
      .useValue(login)
  .overrideProvider(AuthRateLimitService)
  .useValue(rateLimit)
  .compile();

    app =
      moduleRef.createNestApplication();

    app.setGlobalPrefix('api');

    app.useGlobalFilters(
      new HttpExceptionFilter(),
    );

    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );

    await app.init();

    const tokenService =
      new TokenService(new JwtService());

    const issued =
      await tokenService.issueAccessToken(
        userId,
        sessionId,
        result.refreshExpiresAt,
      );

    accessToken = issued.accessToken;
  });

  beforeEach(() => {
    jest.resetAllMocks();

    login.loginWithPassword
      .mockResolvedValue(result);

    login.loginWithGoogle
      .mockResolvedValue(result);

    login.linkGoogleAccount
      .mockResolvedValue({
        googleLinked: true,
      });

    rateLimit.reserveIp
      .mockResolvedValue(undefined);

    prisma.$queryRaw
      .mockResolvedValue([
        {
          id: userId,
          email: passwordDto.email,
          globalRole: 'STUDENT',
          status: 'ACTIVE',
        },
      ]);

    prisma.$executeRaw
      .mockResolvedValue(0);
  });

  afterAll(async () => {
    await app?.close();

    process.env = originalEnv;
  });

  it('should disable login by default', () => {
    expect(isLoginEnabled({}))
      .toBe(false);
  });

  it('should accept explicit development activation', () => {
    expect(
      isLoginEnabled({
        NODE_ENV: 'development',
        LOGIN_ENABLED: 'true',
      }),
    ).toBe(true);
  });

  it.each([
    'production',
    'integration',
    'test',
  ])('should reject activation in %s', (
    environment,
  ) => {
    expect(() =>
      isLoginEnabled({
        NODE_ENV: environment,
        LOGIN_ENABLED: 'true',
      }),
    ).toThrow();
  });

  it('should reject an invalid activation flag', () => {
    expect(() =>
      isLoginEnabled({
        LOGIN_ENABLED: 'yes',
      }),
    ).toThrow();
  });

  it('should reject non-loopback development origins', () => {
    expect(() =>
      getLoginAllowedOrigins({
        CORS_ORIGINS:
          'https://example.com',
      }),
    ).toThrow();
  });

  it('should authenticate using email and password', async () => {
    const response = await request(
      app.getHttpServer(),
    )
      .post('/api/auth/login')
      .send(passwordDto)
      .expect(200);

    expect(response.body)
      .toEqual(result.response);

    expect(login.loginWithPassword)
      .toHaveBeenCalledWith(passwordDto);
  });

  it('should authenticate using Google', async () => {
    const response = await request(
      app.getHttpServer(),
    )
      .post('/api/auth/login/google')
      .send(googleDto)
      .expect(200);

    expect(response.body)
      .toEqual(result.response);

    expect(login.loginWithGoogle)
      .toHaveBeenCalledWith(googleDto);
  });

  it.each([
    '/api/auth/login',
    '/api/auth/login/google',
  ])('should deliver refresh credentials only through a cookie on %s', async (
    endpoint,
  ) => {
    const response = await request(
      app.getHttpServer(),
    )
      .post(endpoint)
      .send(
        endpoint.endsWith('/google')
          ? googleDto
          : passwordDto,
      )
      .expect(200);

    const cookies = response.headers['set-cookie'] as unknown as string[];

    expect(cookies).toHaveLength(1);

    expect(cookies[0])
      .toContain('refresh_token=');

    expect(cookies[0])
      .toContain('HttpOnly');

    expect(cookies[0])
      .toContain('SameSite=Strict');

    expect(cookies[0])
      .toContain('Path=/api/auth');

    expect(cookies[0])
      .toContain('Expires=');

    expect(cookies[0])
      .not.toMatch(/;\s*Secure(?:;|$)/);

    expect(response.body)
      .not.toHaveProperty('refreshToken');

    expect(response.headers['cache-control'])
      .toBe('no-store');
  });

  it('should reject malformed login requests', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({})
      .expect(400);

    expect(login.loginWithPassword)
      .not.toHaveBeenCalled();
  });

  it('should reject additional role fields', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({
        ...passwordDto,
        globalRole: 'TEACHER',
      })
      .expect(400);
  });

  it('should reject malformed Google tokens', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/login/google')
      .send({
        idToken: 'invalid-token',
      })
      .expect(400);
  });

  it('should reject an unauthorized origin', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/login')
      .set('Origin', 'https://example.com')
      .send(passwordDto)
      .expect(403);

    expect(login.loginWithPassword)
      .not.toHaveBeenCalled();
  });

  it('should allow the configured frontend origin', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/login')
      .set('Origin', 'http://localhost:5173')
      .send(passwordDto)
      .expect(200);
  });

  it('should reject cross-site requests', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/login')
      .set('Sec-Fetch-Site', 'cross-site')
      .send(passwordDto)
      .expect(403);
  });

  it('should reject form-encoded authentication', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/login')
      .type('form')
      .send(passwordDto)
      .expect(415);
  });

  it.each([
    '/api/auth/login',
    '/api/auth/login/google',
    '/api/auth/google/link',
  ])('should enforce IP rate limiting on %s', async (
    endpoint,
  ) => {
    rateLimit.reserveIp.mockRejectedValue(
      new HttpException(
        'Too many authentication requests',
        HttpStatus.TOO_MANY_REQUESTS,
      ),
    );

    await request(app.getHttpServer())
      .post(endpoint)
      .set(
        'Authorization',
        `Bearer ${accessToken}`,
      )
      .send(
        endpoint === '/api/auth/login'
          ? passwordDto
          : googleDto,
      )
      .expect(429);

    expect(login.loginWithPassword)
      .not.toHaveBeenCalled();

    expect(login.loginWithGoogle)
      .not.toHaveBeenCalled();

    expect(login.linkGoogleAccount)
      .not.toHaveBeenCalled();
  });

  it('should reject linking without an access token', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/google/link')
      .send(googleDto)
      .expect(401);

    expect(login.linkGoogleAccount)
      .not.toHaveBeenCalled();
  });

  it('should reject invalid bearer credentials', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/google/link')
      .set(
        'Authorization',
        'Bearer invalid-token',
      )
      .send(googleDto)
      .expect(401);
  });

  it('should reject linking without an active database session', async () => {
    prisma.$queryRaw
      .mockResolvedValue([]);

    await request(app.getHttpServer())
      .post('/api/auth/google/link')
      .set(
        'Authorization',
        `Bearer ${accessToken}`,
      )
      .send(googleDto)
      .expect(401);

    expect(login.linkGoogleAccount)
      .not.toHaveBeenCalled();
  });

  it('should allow authenticated Google account linking', async () => {
    const response = await request(
      app.getHttpServer(),
    )
      .post('/api/auth/google/link')
      .set(
        'Authorization',
        `Bearer ${accessToken}`,
      )
      .send(googleDto)
      .expect(200);

    expect(response.body)
      .toEqual({
        googleLinked: true,
      });

    expect(login.linkGoogleAccount)
      .toHaveBeenCalledWith(
        `Bearer ${accessToken}`,
        googleDto,
      );

    expect(response.headers['set-cookie'])
      .toBeUndefined();
  });

  it('should preserve disabled registration', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/register')
      .send(googleDto)
      .expect(404);
  });

  it('should document all three authentication endpoints', () => {
    const config =
      new DocumentBuilder()
        .setTitle('Agile Software API')
        .setVersion('1.0')
        .addBearerAuth(
          {
            type: 'http',
            scheme: 'bearer',
            bearerFormat: 'JWT',
          },
          'access-token',
        )
        .build();

    const document =
      SwaggerModule.createDocument(
        app,
        config,
      );

    expect(
      document.paths['/api/auth/login']?.post,
    ).toBeDefined();

    expect(
      document.paths['/api/auth/login/google']?.post,
    ).toBeDefined();

    expect(
      document.paths['/api/auth/google/link']?.post
        ?.security,
    ).toContainEqual({
      'access-token': [],
    });
  });
});