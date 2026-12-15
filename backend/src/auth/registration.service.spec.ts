/**
 * TEST GUIDE
 * Automated tests for registration.service. Covered suite: Registration initiation API.
 * Arrange inputs/mocks, execute the behavior and assert the expected result. These tests
 * document the existing contract; they do not change the application.
 */


import {
  INestApplication,
  ValidationPipe,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { EmailService } from '../email/email.service';
import { HttpExceptionFilter } from '../common/filters/http-exception.filter';
import { RegistrationModule } from './registration.module';
import { RegistrationSecurityService } from './registration-security.service';
import { RegistrationRateLimitService } from './registration-rate-limit.service';
import { RegistrationRateLimitGuard } from './registration-rate-limit.guard';

describe('Registration initiation API', () => {
  let app: INestApplication;

  const endpoint = '/api/auth/register';

  const passwordHash = '$argon2id$synthetic-test-hash';

  const otpHash = 'a'.repeat(64);

  const dto = {
    name: 'Test Student',
    email: 'student@inspiria.edu.in',
    password: 'TestPassword123!',
    confirmPassword: 'TestPassword123!',
  };

  const prisma = {
    $transaction: jest.fn(),
    $queryRaw: jest.fn(),
    user: {
      findUnique: jest.fn(),
      create: jest.fn(),
    },
    registrationVerification: {
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
  };

  const security = {
    hashPassword: jest.fn(),
    generateOtp: jest.fn(),
    hashOtp: jest.fn(),
    getOtpExpiresAt: jest.fn(),
  };

  const emailService = {
    sendRegistrationOtp: jest.fn(),
  };

  const rateLimit = {
    lockEmail: jest.fn(),
    now: jest.fn(),
    reserveEmail: jest.fn(),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [RegistrationModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .overrideProvider(RegistrationSecurityService)
      .useValue(security)
      .overrideProvider(EmailService)
      .useValue(emailService)
      .overrideProvider(RegistrationRateLimitService)
      .useValue(rateLimit)
      .overrideGuard(RegistrationRateLimitGuard)
      .useValue({
        canActivate: () => true,
      })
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

    // Mock the registration database transaction.
    prisma.$transaction.mockImplementation(
      async (
        callback: (
          tx: typeof prisma,
        ) => Promise<unknown>,
      ) => callback(prisma),
    );

    prisma.$queryRaw.mockResolvedValue([]);

    // Mock durable rate-limit operations.
    rateLimit.lockEmail.mockResolvedValue(
      'a'.repeat(64),
    );

    rateLimit.now.mockImplementation(
      async () => new Date(),
    );

    rateLimit.reserveEmail.mockImplementation(
      async (
        _tx: unknown,
        _key: string,
        issuedAt: Date,
      ) => ({
        sendCount: 1,
        windowStartedAt: issuedAt,
      }),
    );

    prisma.user.findUnique.mockResolvedValue(null);

    prisma.registrationVerification.findUnique
      .mockResolvedValue(null);

    prisma.registrationVerification.create
      .mockResolvedValue({
        id: 'test-registration-id',
      });

    security.hashPassword.mockResolvedValue(
      passwordHash,
    );

    security.generateOtp.mockReturnValue(
      '012345',
    );

    security.hashOtp.mockReturnValue(
      otpHash,
    );

    security.getOtpExpiresAt.mockImplementation(
      (issuedAt: Date) =>
        new Date(issuedAt.getTime() + 600_000),
    );

    emailService.sendRegistrationOtp
      .mockResolvedValue(undefined);
  });

  afterAll(async () => {
    await app.close();
  });

  it('should initiate registration and return 202', async () => {
    const response = await request(
      app.getHttpServer(),
    )
      .post(endpoint)
      .send(dto)
      .expect(202);

    expect(response.body).toEqual({
      message: 'Verification code sent',
      registrationId: expect.stringMatching(
        /^[0-9a-f-]{36}$/,
      ),
      expiresIn: 600,
    });

    expect(
      prisma.registrationVerification.create,
    ).toHaveBeenCalledTimes(1);

    expect(
      emailService.sendRegistrationOtp,
    ).toHaveBeenCalledWith(
      dto.email,
      '012345',
    );
  });

  it('should store only hashed registration credentials', async () => {
    const response = await request(
      app.getHttpServer(),
    )
      .post(endpoint)
      .send(dto)
      .expect(202);

    const data =
      prisma.registrationVerification.create
        .mock.calls[0][0].data;

    expect(data).toEqual({
      id: response.body.registrationId,
      email: dto.email,
      name: dto.name,
      passwordHash,
      otpHash,
      usedOtpHashes: [otpHash],
      expiresAt: expect.any(Date),
      failedAttempts: 0,
      sendCount: 1,
      sendWindowStartedAt: expect.any(Date),
      lastSentAt: expect.any(Date),
    });

    expect(
      security.hashPassword,
    ).toHaveBeenCalledWith(dto.password);

    expect(
      security.hashOtp,
    ).toHaveBeenCalledWith(
      response.body.registrationId,
      '012345',
    );

    expect(data).not.toHaveProperty('password');
    expect(data).not.toHaveProperty('confirmPassword');
    expect(data).not.toHaveProperty('otp');
  });

  it('should initialize a ten-minute expiry', async () => {
    await request(app.getHttpServer())
      .post(endpoint)
      .send(dto)
      .expect(202);

    const data =
      prisma.registrationVerification.create
        .mock.calls[0][0].data;

    expect(
      data.expiresAt.getTime() -
      data.lastSentAt.getTime(),
    ).toBe(600_000);

    expect(data.sendWindowStartedAt).toEqual(
      data.lastSentAt,
    );
  });

  it('should persist the challenge before sending the email', async () => {
    await request(app.getHttpServer())
      .post(endpoint)
      .send(dto)
      .expect(202);

    expect(
      prisma.registrationVerification.create
        .mock.invocationCallOrder[0],
    ).toBeLessThan(
      emailService.sendRegistrationOtp
        .mock.invocationCallOrder[0],
    );
  });

  it('should not create a permanent user', async () => {
    await request(app.getHttpServer())
      .post(endpoint)
      .send(dto)
      .expect(202);

    expect(
      prisma.user.create,
    ).not.toHaveBeenCalled();
  });

  it('should normalize the name and email', async () => {
    await request(app.getHttpServer())
      .post(endpoint)
      .send({
        ...dto,
        name: '  Test Student  ',
        email: '  STUDENT@INSPIRIA.EDU.IN  ',
      })
      .expect(202);

    expect(
      prisma.user.findUnique,
    ).toHaveBeenCalledWith({
      where: {
        email: dto.email,
      },
      select: {
        id: true,
      },
    });

    expect(
      prisma.registrationVerification.create,
    ).toHaveBeenCalledWith({
      data: expect.objectContaining({
        name: dto.name,
        email: dto.email,
      }),
      select: {
        id: true,
      },
    });
  });

  it('should reject an existing user', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 'existing-user',
    });

    await request(app.getHttpServer())
      .post(endpoint)
      .send(dto)
      .expect(409);

    expect(
      security.hashPassword,
    ).not.toHaveBeenCalled();

    expect(
      prisma.registrationVerification.create,
    ).not.toHaveBeenCalled();

    expect(
      emailService.sendRegistrationOtp,
    ).not.toHaveBeenCalled();
  });

  it('should reject an existing registration challenge without overwriting it', async () => {
    prisma.registrationVerification.findUnique
      .mockResolvedValue({
        id: 'existing-registration',
        expiresAt: new Date(
          Date.now() + 600_000,
        ),
        lastSentAt: new Date(),
        usedOtpHashes: [otpHash],
      });

    await request(app.getHttpServer())
      .post(endpoint)
      .send(dto)
      .expect(409);

    expect(
      security.hashPassword,
    ).not.toHaveBeenCalled();

    expect(
      prisma.registrationVerification.create,
    ).not.toHaveBeenCalled();

    expect(
      prisma.registrationVerification.update,
    ).not.toHaveBeenCalled();

    expect(
      prisma.registrationVerification.delete,
    ).not.toHaveBeenCalled();

    expect(
      emailService.sendRegistrationOtp,
    ).not.toHaveBeenCalled();
  });

  it('should handle concurrent duplicate challenge creation', async () => {
    prisma.registrationVerification.create
      .mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError(
          'Unique constraint failed',
          {
            code: 'P2002',
            clientVersion: '7.10.1',
          },
        ),
      );

    await request(app.getHttpServer())
      .post(endpoint)
      .send(dto)
      .expect(409);

    expect(
      emailService.sendRegistrationOtp,
    ).not.toHaveBeenCalled();
  });

  it('should return 503 when email delivery fails', async () => {
    emailService.sendRegistrationOtp
      .mockRejectedValue(
        new Error('Internal SMTP failure'),
      );

    const response = await request(
      app.getHttpServer(),
    )
      .post(endpoint)
      .send(dto)
      .expect(503);

    expect(response.body.message).toBe(
      'Unable to send verification email',
    );

    expect(
      prisma.registrationVerification.create,
    ).toHaveBeenCalledTimes(1);

    expect(
      prisma.registrationVerification.delete,
    ).not.toHaveBeenCalled();

    expect(
      prisma.user.create,
    ).not.toHaveBeenCalled();
  });

  it('should reject a non-institutional email', async () => {
    await request(app.getHttpServer())
      .post(endpoint)
      .send({
        ...dto,
        email: 'student@gmail.com',
      })
      .expect(400);

    expect(
      prisma.user.findUnique,
    ).not.toHaveBeenCalled();

    expect(
      emailService.sendRegistrationOtp,
    ).not.toHaveBeenCalled();
  });

  it('should reject mismatched passwords', async () => {
    await request(app.getHttpServer())
      .post(endpoint)
      .send({
        ...dto,
        confirmPassword: 'DifferentPassword123!',
      })
      .expect(400);

    expect(
      security.hashPassword,
    ).not.toHaveBeenCalled();

    expect(
      prisma.registrationVerification.create,
    ).not.toHaveBeenCalled();
  });

  it('should reject unauthorized role fields', async () => {
    await request(app.getHttpServer())
      .post(endpoint)
      .send({
        ...dto,
        globalRole: 'TEACHER',
      })
      .expect(400);

    expect(
      prisma.user.findUnique,
    ).not.toHaveBeenCalled();
  });

  it('should reject invalid database text input', async () => {
    await request(app.getHttpServer())
      .post(endpoint)
      .send({
        ...dto,
        name: 'Student\u0000Name',
      })
      .expect(400);

    expect(
      prisma.registrationVerification.create,
    ).not.toHaveBeenCalled();
  });

  it('should hide unexpected database errors', async () => {
    prisma.registrationVerification.create
      .mockRejectedValue(
        new Error('Sensitive internal database error'),
      );

    const response = await request(
      app.getHttpServer(),
    )
      .post(endpoint)
      .send(dto)
      .expect(500);

    expect(response.body.message).toBe(
      'Internal server error',
    );

    expect(
      emailService.sendRegistrationOtp,
    ).not.toHaveBeenCalled();
  });

  it('should not expose sensitive credentials in the response', async () => {
    const response = await request(
      app.getHttpServer(),
    )
      .post(endpoint)
      .send(dto)
      .expect(202);

    expect(response.body).not.toHaveProperty('otp');
    expect(response.body).not.toHaveProperty('otpHash');
    expect(response.body).not.toHaveProperty('password');
    expect(response.body).not.toHaveProperty('passwordHash');
    expect(response.body).not.toHaveProperty('confirmPassword');
    expect(response.body).not.toHaveProperty('globalRole');
    expect(response.body).not.toHaveProperty('status');
    expect(response.body).not.toHaveProperty('usedOtpHashes');
  });

  // T012.11 — Expired registration recovery.
  it('should replace an expired challenge without resetting rate history', async () => {
    prisma.registrationVerification.findUnique
      .mockResolvedValue({
        id: 'expired-registration',
        expiresAt: new Date(
          Date.now() - 1000,
        ),
        lastSentAt: new Date(
          Date.now() - 660_000,
        ),
        usedOtpHashes: [otpHash],
      });

    rateLimit.reserveEmail.mockImplementationOnce(
      async (
        _tx: unknown,
        _key: string,
        issuedAt: Date,
      ) => ({
        sendCount: 3,
        windowStartedAt: new Date(
          issuedAt.getTime() - 660_000,
        ),
      }),
    );

    await request(app.getHttpServer())
      .post(endpoint)
      .send(dto)
      .expect(202);

    expect(
      prisma.registrationVerification.delete,
    ).toHaveBeenCalledWith({
      where: {
        id: 'expired-registration',
      },
      select: {
        id: true,
      },
    });

    expect(
      prisma.registrationVerification.create,
    ).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          sendCount: 3,
          failedAttempts: 0,
        }),
      }),
    );
  });
});
