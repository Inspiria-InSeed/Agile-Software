/**
 * TEST GUIDE
 * Automated tests for registration verification. Covered suite: Registration verification
 * API. Arrange inputs/mocks, execute the behavior and assert the expected result. These
 * tests document the existing contract; they do not change the application.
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

describe('Registration verification API', () => {
  let app: INestApplication;

  const endpoint = '/api/auth/register/verify';

  const registrationId =
    '550e8400-e29b-41d4-a716-446655440000';

  const userId =
    '550e8400-e29b-41d4-a716-446655440001';

  const validOtp = '012345';

  const passwordHash = '$argon2id$synthetic-test-hash';

  const otpHash = 'a'.repeat(64);

  const dto = {
    registrationId,
    otp: validOtp,
  };

  const registeredUser = {
    id: userId,
    name: 'Test Student',
    email: 'student@inspiria.edu.in',
    globalRole: 'STUDENT',
    status: 'ACTIVE',
    createdAt: new Date(
      '2026-12-06T06:30:00.000Z',
    ),
  };

  function makeRegistration() {
    return {
      id: registrationId,
      email: registeredUser.email,
      name: registeredUser.name,
      passwordHash,
      otpHash,
      expiresAt: new Date(Date.now() + 600_000),
      failedAttempts: 0,
    };
  }

  const tx = {
    $queryRaw: jest.fn(),
    user: {
      findUnique: jest.fn(),
      create: jest.fn(),
    },
    registrationVerification: {
      findUnique: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
  };

  const transactionCompleted = jest.fn();

  const prisma = {
    $transaction: jest.fn(),
  };

  const security = {
    isOtpExpired: jest.fn(),
    verifyOtp: jest.fn(),
    hashPassword: jest.fn(),
    generateOtp: jest.fn(),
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

    // Simulate successful transaction completion.
    prisma.$transaction.mockImplementation(
      async (
        callback: (
          client: typeof tx,
        ) => Promise<unknown>,
      ) => {
        const result = await callback(tx);

        transactionCompleted();

        return result;
      },
    );

    tx.$queryRaw.mockResolvedValue([
      { id: registrationId },
    ]);

    tx.registrationVerification.findUnique
      .mockResolvedValue(makeRegistration());

    tx.registrationVerification.update
      .mockResolvedValue({
        id: registrationId,
      });

    tx.registrationVerification.delete
      .mockResolvedValue({
        id: registrationId,
      });

    tx.user.findUnique.mockResolvedValue(null);

    tx.user.create.mockResolvedValue(
      registeredUser,
    );

    security.verifyOtp.mockReturnValue(true);

    // Evaluate expiry using the supplied database time.
    security.isOtpExpired.mockImplementation(
      (
        expiresAt: Date,
        now: Date = new Date(),
      ) =>
        now.getTime() >= expiresAt.getTime(),
    );
  });

  afterAll(async () => {
    await app.close();
  });

  it('should create an active student after successful OTP verification', async () => {
    const response = await request(
      app.getHttpServer(),
    )
      .post(endpoint)
      .send(dto)
      .expect(201);

    expect(response.body).toEqual({
      ...registeredUser,
      createdAt:
        registeredUser.createdAt.toISOString(),
    });

    expect(
      tx.user.create,
    ).toHaveBeenCalledWith({
      data: {
        email: registeredUser.email,
        name: registeredUser.name,
        passwordHash,
        googleSubject: null,
        globalRole: 'STUDENT',
        status: 'ACTIVE',
      },
      select: {
        id: true,
        name: true,
        email: true,
        globalRole: true,
        status: true,
        createdAt: true,
      },
    });

    expect(transactionCompleted)
      .toHaveBeenCalledTimes(1);
  });

  it('should consume the verification record after account creation', async () => {
    await request(app.getHttpServer())
      .post(endpoint)
      .send(dto)
      .expect(201);

    expect(
      tx.registrationVerification.delete,
    ).toHaveBeenCalledWith({
      where: {
        id: registrationId,
      },
      select: {
        id: true,
      },
    });

    expect(
      tx.user.create.mock.invocationCallOrder[0],
    ).toBeLessThan(
      tx.registrationVerification.delete
        .mock.invocationCallOrder[0],
    );
  });

  it('should lock the verification record before reading it', async () => {
    await request(app.getHttpServer())
      .post(endpoint)
      .send(dto)
      .expect(201);

    expect(tx.$queryRaw)
      .toHaveBeenCalledTimes(1);

    expect(
      tx.$queryRaw.mock.invocationCallOrder[0],
    ).toBeLessThan(
      tx.registrationVerification.findUnique
        .mock.invocationCallOrder[0],
    );

    expect(
      tx.$queryRaw.mock.invocationCallOrder[0],
    ).toBeLessThan(
      rateLimit.now.mock.invocationCallOrder[0],
    );
  });

  it('should verify the OTP against its stored hash', async () => {
    await request(app.getHttpServer())
      .post(endpoint)
      .send(dto)
      .expect(201);

    expect(
      security.verifyOtp,
    ).toHaveBeenCalledWith(
      registrationId,
      validOtp,
      otpHash,
    );
  });

  it('should increment and commit a failed verification attempt', async () => {
    security.verifyOtp.mockReturnValue(false);

    const response = await request(
      app.getHttpServer(),
    )
      .post(endpoint)
      .send({
        ...dto,
        otp: '654321',
      })
      .expect(400);

    expect(response.body.message).toBe(
      'Invalid or expired verification code',
    );

    expect(
      tx.registrationVerification.update,
    ).toHaveBeenCalledWith({
      where: {
        id: registrationId,
      },
      data: {
        failedAttempts: {
          increment: 1,
        },
      },
      select: {
        id: true,
      },
    });

    expect(transactionCompleted)
      .toHaveBeenCalledTimes(1);

    expect(tx.user.create)
      .not.toHaveBeenCalled();

    expect(tx.registrationVerification.delete)
      .not.toHaveBeenCalled();
  });

  it('should persist the fifth incorrect attempt', async () => {
    tx.registrationVerification.findUnique
      .mockResolvedValue({
        ...makeRegistration(),
        failedAttempts: 4,
      });

    security.verifyOtp.mockReturnValue(false);

    await request(app.getHttpServer())
      .post(endpoint)
      .send(dto)
      .expect(400);

    expect(
      tx.registrationVerification.update,
    ).toHaveBeenCalledWith({
      where: {
        id: registrationId,
      },
      data: {
        failedAttempts: {
          increment: 1,
        },
      },
      select: {
        id: true,
      },
    });

    expect(transactionCompleted)
      .toHaveBeenCalledTimes(1);
  });

  it('should reject an exhausted challenge even with the correct OTP', async () => {
    tx.registrationVerification.findUnique
      .mockResolvedValue({
        ...makeRegistration(),
        failedAttempts: 5,
      });

    await request(app.getHttpServer())
      .post(endpoint)
      .send(dto)
      .expect(400);

    expect(security.verifyOtp)
      .not.toHaveBeenCalled();

    expect(tx.registrationVerification.update)
      .not.toHaveBeenCalled();

    expect(tx.user.create)
      .not.toHaveBeenCalled();
  });

  it('should reject an expired OTP', async () => {
    tx.registrationVerification.findUnique
      .mockResolvedValue({
        ...makeRegistration(),
        expiresAt: new Date(
          Date.now() - 1000,
        ),
      });

    await request(app.getHttpServer())
      .post(endpoint)
      .send(dto)
      .expect(400);

    expect(security.verifyOtp)
      .not.toHaveBeenCalled();

    expect(tx.user.create)
      .not.toHaveBeenCalled();

    expect(tx.registrationVerification.update)
      .not.toHaveBeenCalled();
  });

  it('should reject a nonexistent registration', async () => {
    tx.$queryRaw.mockResolvedValue([]);

    await request(app.getHttpServer())
      .post(endpoint)
      .send(dto)
      .expect(400);

    expect(tx.registrationVerification.findUnique)
      .not.toHaveBeenCalled();

    expect(tx.user.create)
      .not.toHaveBeenCalled();
  });

  it('should reject an unavailable verification record', async () => {
    tx.registrationVerification.findUnique
      .mockResolvedValue(null);

    await request(app.getHttpServer())
      .post(endpoint)
      .send(dto)
      .expect(400);

    expect(tx.user.create)
      .not.toHaveBeenCalled();
  });

  it('should reject an existing account after successful OTP verification', async () => {
    tx.user.findUnique.mockResolvedValue({
      id: 'existing-user',
    });

    await request(app.getHttpServer())
      .post(endpoint)
      .send(dto)
      .expect(409);

    expect(tx.user.create)
      .not.toHaveBeenCalled();

    expect(tx.registrationVerification.delete)
      .not.toHaveBeenCalled();
  });

  it('should handle concurrent duplicate account creation', async () => {
    tx.user.create.mockRejectedValue(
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

    expect(tx.registrationVerification.delete)
      .not.toHaveBeenCalled();

    expect(transactionCompleted)
      .not.toHaveBeenCalled();
  });

  it('should not complete the transaction when account creation fails', async () => {
    tx.user.create.mockRejectedValue(
      new Error('Internal database failure'),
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

    expect(tx.registrationVerification.delete)
      .not.toHaveBeenCalled();

    expect(transactionCompleted)
      .not.toHaveBeenCalled();
  });

  it('should not complete the transaction when OTP consumption fails', async () => {
    tx.registrationVerification.delete
      .mockRejectedValue(
        new Error('Database deletion failure'),
      );

    await request(app.getHttpServer())
      .post(endpoint)
      .send(dto)
      .expect(500);

    expect(tx.user.create)
      .toHaveBeenCalledTimes(1);

    expect(transactionCompleted)
      .not.toHaveBeenCalled();
  });

  it('should reject reuse of a consumed registration challenge', async () => {
    await request(app.getHttpServer())
      .post(endpoint)
      .send(dto)
      .expect(201);

    tx.$queryRaw.mockResolvedValue([]);

    await request(app.getHttpServer())
      .post(endpoint)
      .send(dto)
      .expect(400);

    expect(tx.user.create)
      .toHaveBeenCalledTimes(1);
  });

  it('should normalize the registration UUID case', async () => {
    await request(app.getHttpServer())
      .post(endpoint)
      .send({
        ...dto,
        registrationId:
          registrationId.toUpperCase(),
      })
      .expect(201);

    expect(
      tx.registrationVerification.findUnique,
    ).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: registrationId,
        },
      }),
    );
  });

  it('should reject an invalid UUID', async () => {
    await request(app.getHttpServer())
      .post(endpoint)
      .send({
        ...dto,
        registrationId: 'invalid-uuid',
      })
      .expect(400);

    expect(prisma.$transaction)
      .not.toHaveBeenCalled();
  });

  it('should reject malformed OTP input', async () => {
    await request(app.getHttpServer())
      .post(endpoint)
      .send({
        ...dto,
        otp: '12345',
      })
      .expect(400);

    expect(prisma.$transaction)
      .not.toHaveBeenCalled();
  });

  it('should reject unauthorized role assignment', async () => {
    await request(app.getHttpServer())
      .post(endpoint)
      .send({
        ...dto,
        globalRole: 'TEACHER',
      })
      .expect(400);

    expect(prisma.$transaction)
      .not.toHaveBeenCalled();
  });

  it('should not expose sensitive account information', async () => {
    const response = await request(
      app.getHttpServer(),
    )
      .post(endpoint)
      .send(dto)
      .expect(201);

    expect(response.body)
      .not.toHaveProperty('password');

    expect(response.body)
      .not.toHaveProperty('passwordHash');

    expect(response.body)
      .not.toHaveProperty('otp');

    expect(response.body)
      .not.toHaveProperty('otpHash');

    expect(response.body)
      .not.toHaveProperty('googleSubject');

    expect(response.body)
      .not.toHaveProperty('usedOtpHashes');
  });

  it('should not generate another password hash or send another email', async () => {
    await request(app.getHttpServer())
      .post(endpoint)
      .send(dto)
      .expect(201);

    expect(security.hashPassword)
      .not.toHaveBeenCalled();

    expect(security.generateOtp)
      .not.toHaveBeenCalled();

    expect(emailService.sendRegistrationOtp)
      .not.toHaveBeenCalled();
  });

  // Database-clock expiry and clock-skew protection.

  it('should reject an OTP expired according to the database clock', async () => {
    const expiresAt = new Date(
      Date.now() + 600_000,
    );

    const databaseTime = new Date(
      expiresAt.getTime() + 1000,
    );

    tx.registrationVerification.findUnique
      .mockResolvedValue({
        ...makeRegistration(),
        expiresAt,
      });

    rateLimit.now.mockResolvedValueOnce(
      databaseTime,
    );

    await request(app.getHttpServer())
      .post(endpoint)
      .send(dto)
      .expect(400);

    expect(rateLimit.now)
      .toHaveBeenCalledWith(tx);

    expect(security.isOtpExpired)
      .toHaveBeenCalledWith(
        expiresAt,
        databaseTime,
      );

    expect(security.verifyOtp)
      .not.toHaveBeenCalled();

    expect(tx.user.create)
      .not.toHaveBeenCalled();

    expect(tx.registrationVerification.update)
      .not.toHaveBeenCalled();

    expect(tx.registrationVerification.delete)
      .not.toHaveBeenCalled();
  });

  it('should accept a valid OTP according to the database clock', async () => {
    const expiresAt = new Date(
      Date.now() - 1000,
    );

    const databaseTime = new Date(
      expiresAt.getTime() - 1000,
    );

    tx.registrationVerification.findUnique
      .mockResolvedValue({
        ...makeRegistration(),
        expiresAt,
      });

    rateLimit.now.mockResolvedValueOnce(
      databaseTime,
    );

    await request(app.getHttpServer())
      .post(endpoint)
      .send(dto)
      .expect(201);

    expect(rateLimit.now)
      .toHaveBeenCalledWith(tx);

    expect(security.isOtpExpired)
      .toHaveBeenCalledWith(
        expiresAt,
        databaseTime,
      );

    expect(security.verifyOtp)
      .toHaveBeenCalledWith(
        registrationId,
        validOtp,
        otpHash,
      );

    expect(tx.user.create)
      .toHaveBeenCalledTimes(1);

    expect(transactionCompleted)
      .toHaveBeenCalledTimes(1);
  });

  it('should reject an OTP at the exact database expiry boundary', async () => {
    const expiresAt = new Date(
      Date.now() + 600_000,
    );

    tx.registrationVerification.findUnique
      .mockResolvedValue({
        ...makeRegistration(),
        expiresAt,
      });

    rateLimit.now.mockResolvedValueOnce(
      expiresAt,
    );

    await request(app.getHttpServer())
      .post(endpoint)
      .send(dto)
      .expect(400);

    expect(security.isOtpExpired)
      .toHaveBeenCalledWith(
        expiresAt,
        expiresAt,
      );

    expect(security.verifyOtp)
      .not.toHaveBeenCalled();

    expect(tx.user.create)
      .not.toHaveBeenCalled();

    expect(tx.registrationVerification.update)
      .not.toHaveBeenCalled();

    expect(tx.registrationVerification.delete)
      .not.toHaveBeenCalled();
  });

  it('should prevent verification when the database clock is unavailable', async () => {
    rateLimit.now.mockRejectedValueOnce(
      new Error('Database clock unavailable'),
    );

    const response = await request(
      app.getHttpServer(),
    )
      .post(endpoint)
      .send(dto)
      .expect(500);

    expect(response.body.message)
      .toBe('Internal server error');

    expect(security.isOtpExpired)
      .not.toHaveBeenCalled();

    expect(security.verifyOtp)
      .not.toHaveBeenCalled();

    expect(tx.user.create)
      .not.toHaveBeenCalled();

    expect(tx.registrationVerification.update)
      .not.toHaveBeenCalled();

    expect(tx.registrationVerification.delete)
      .not.toHaveBeenCalled();

    expect(transactionCompleted)
      .not.toHaveBeenCalled();
  });
});
