
import {
  INestApplication,
  ValidationPipe,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  DocumentBuilder,
  SwaggerModule,
} from '@nestjs/swagger';
import request from 'supertest';
import { AppModule } from '../app.module';
import { PrismaService } from '../prisma/prisma.service';
import { EmailService } from '../email/email.service';
import { HttpExceptionFilter } from '../common/filters/http-exception.filter';
import { GoogleAuthService } from './google-auth.service';
import { RegistrationService } from './registration.service';
import { RegistrationResendService } from './registration-resend.service';
import { RegistrationSecurityService } from './registration-security.service';
import { RegistrationRateLimitService } from './registration-rate-limit.service';

describe('Enabled registration API', () => {
  let app: INestApplication;
  const originalEnv = process.env;

  const endpoint = '/api/auth/register';

  const registrationId =
    '550e8400-e29b-41d4-a716-446655440000';

  const registrationDto = {
    name: 'Test Student',
    email: 'student@inspiria.edu.in',
    password: 'TestPassword123!',
    confirmPassword: 'TestPassword123!',
  };

  const verificationDto = {
    registrationId,
    otp: '012345',
  };

  const resendDto = {
    registrationId,
  };

  const initiationResponse = {
    message: 'Verification code sent',
    registrationId,
    expiresIn: 600,
  };

  const registeredUser = {
    id: '550e8400-e29b-41d4-a716-446655440001',
    name: registrationDto.name,
    email: registrationDto.email,
    globalRole: 'STUDENT',
    status: 'ACTIVE',
    createdAt: new Date(
      '2026-12-06T06:30:00.000Z',
    ),
  };

  const prisma = {
    $transaction: jest.fn(),
    user: {
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
  };

  const registrationService = {
    initiateRegistration: jest.fn(),
    verifyRegistration: jest.fn(),
  };

  const resendService = {
    resendRegistration: jest.fn(),
  };

  const security = {
    hashPassword: jest.fn(),
    generateOtp: jest.fn(),
  };

  const emailService = {
    sendRegistrationOtp: jest.fn(),
  };

  const rateLimit = {
    reserveIp: jest.fn(),
  };

  const googleAuthService = {
    verifyIdToken: jest.fn(),
  };

  beforeAll(async () => {
    process.env = {
      ...originalEnv,
      NODE_ENV: 'development',
      REGISTRATION_ENABLED: 'true',
      LOGIN_ENABLED: 'false',
      JWT_SECRET: 'ab'.repeat(32),
      JWT_EXPIRES_IN: '15m',
      REGISTRATION_OTP_SECRET: 'cd'.repeat(32),
      REGISTRATION_RATE_LIMIT_SECRET: 'ef'.repeat(32),
    };

    const moduleRef =
      await Test.createTestingModule({
        imports: [
          AppModule.forRoot({
            NODE_ENV: 'development',
            REGISTRATION_ENABLED: 'true',
          }),
        ],
      })
        .overrideProvider(PrismaService)
        .useValue(prisma)
        .overrideProvider(RegistrationService)
        .useValue(registrationService)
        .overrideProvider(RegistrationResendService)
        .useValue(resendService)
        .overrideProvider(RegistrationSecurityService)
        .useValue(security)
        .overrideProvider(EmailService)
        .useValue(emailService)
        .overrideProvider(RegistrationRateLimitService)
        .useValue(rateLimit)
        .overrideProvider(GoogleAuthService)
        .useValue(googleAuthService)
        .compile();

    app = moduleRef.createNestApplication();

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
  });

  beforeEach(() => {
    jest.resetAllMocks();

    rateLimit.reserveIp.mockResolvedValue(
      undefined,
    );

    registrationService.initiateRegistration
      .mockResolvedValue(initiationResponse);

    registrationService.verifyRegistration
      .mockResolvedValue(registeredUser);

    resendService.resendRegistration
      .mockResolvedValue(initiationResponse);
  });

  afterAll(async () => {
    await app.close();
    process.env = originalEnv;
  });

  it('should expose manual registration when explicitly enabled', async () => {
    const response = await request(
      app.getHttpServer(),
    )
      .post(endpoint)
      .send(registrationDto)
      .expect(202);

    expect(response.body)
      .toEqual(initiationResponse);

    expect(
      registrationService.initiateRegistration,
    ).toHaveBeenCalledWith(registrationDto);

    expect(rateLimit.reserveIp)
      .toHaveBeenCalledTimes(1);
  });

  it('should expose OTP verification when registration is enabled', async () => {
    const response = await request(
      app.getHttpServer(),
    )
      .post(`${endpoint}/verify`)
      .send(verificationDto)
      .expect(201);

    expect(response.body).toEqual({
      ...registeredUser,
      createdAt:
        registeredUser.createdAt.toISOString(),
    });

    expect(
      registrationService.verifyRegistration,
    ).toHaveBeenCalledWith(verificationDto);

    expect(rateLimit.reserveIp)
      .toHaveBeenCalledTimes(1);
  });

  it('should expose OTP resend when registration is enabled', async () => {
    const response = await request(
      app.getHttpServer(),
    )
      .post(`${endpoint}/resend`)
      .send(resendDto)
      .expect(202);

    expect(response.body)
      .toEqual(initiationResponse);

    expect(
      resendService.resendRegistration,
    ).toHaveBeenCalledWith(resendDto);

    expect(rateLimit.reserveIp)
      .toHaveBeenCalledTimes(1);
  });

  it('should reject public Google-token registration', async () => {
    await request(app.getHttpServer())
      .post(endpoint)
      .send({
        idToken:
          'eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiJ0ZXN0In0.c2lnbmF0dXJl',
      })
      .expect(400);

    expect(
      googleAuthService.verifyIdToken,
    ).not.toHaveBeenCalled();

    expect(
      registrationService.initiateRegistration,
    ).not.toHaveBeenCalled();

    expect(prisma.user.create)
      .not.toHaveBeenCalled();

    expect(emailService.sendRegistrationOtp)
      .not.toHaveBeenCalled();
  });

  it('should reject unauthorized account role assignment', async () => {
    await request(app.getHttpServer())
      .post(endpoint)
      .send({
        ...registrationDto,
        globalRole: 'TEACHER',
      })
      .expect(400);

    expect(
      registrationService.initiateRegistration,
    ).not.toHaveBeenCalled();

    expect(prisma.user.create)
      .not.toHaveBeenCalled();

    expect(emailService.sendRegistrationOtp)
      .not.toHaveBeenCalled();
  });

  it.each([
    {
      route: endpoint,
      body: registrationDto,
    },
    {
      route: `${endpoint}/verify`,
      body: verificationDto,
    },
    {
      route: `${endpoint}/resend`,
      body: resendDto,
    },
  ])('should enforce rate limiting on $route', async ({
    route,
    body,
  }) => {
    rateLimit.reserveIp.mockRejectedValueOnce(
      new HttpException(
        'Too many registration requests',
        HttpStatus.TOO_MANY_REQUESTS,
      ),
    );

    const response = await request(
      app.getHttpServer(),
    )
      .post(route)
      .send(body)
      .expect(429);

    expect(response.body.statusCode)
      .toBe(429);

    expect(response.body.success)
      .toBe(false);

    expect(rateLimit.reserveIp)
      .toHaveBeenCalledTimes(1);

    expect(
      registrationService.initiateRegistration,
    ).not.toHaveBeenCalled();

    expect(
      registrationService.verifyRegistration,
    ).not.toHaveBeenCalled();

    expect(
      resendService.resendRegistration,
    ).not.toHaveBeenCalled();

    expect(emailService.sendRegistrationOtp)
      .not.toHaveBeenCalled();

    expect(prisma.$transaction)
      .not.toHaveBeenCalled();
  });

  it('should expose all registration endpoints in Swagger', () => {
    const config = new DocumentBuilder()
      .setTitle('Agile Software API')
      .setVersion('1.0')
      .build();

    const document =
      SwaggerModule.createDocument(
        app,
        config,
      );

    expect(
      document.paths[endpoint]?.post,
    ).toBeDefined();

    expect(
      document.paths[`${endpoint}/verify`]?.post,
    ).toBeDefined();

    expect(
      document.paths[`${endpoint}/resend`]?.post,
    ).toBeDefined();
  });
});
