/**
 * TEST GUIDE
 * Automated tests for registration resend. Covered suite: Registration OTP resend API.
 * Arrange inputs/mocks, execute the behavior and assert the expected result. These tests
 * document the existing contract; they do not change the application.
 */


import {
  INestApplication,
  ValidationPipe,
  HttpException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { PrismaService } from '../prisma/prisma.service';
import { EmailService } from '../email/email.service';
import { HttpExceptionFilter } from '../common/filters/http-exception.filter';
import { RegistrationModule } from './registration.module';
import { RegistrationSecurityService } from './registration-security.service';
import { RegistrationRateLimitService } from './registration-rate-limit.service';
import { RegistrationRateLimitGuard } from './registration-rate-limit.guard';

describe('Registration OTP resend API', () => {
  let app: INestApplication;

  const endpoint = '/api/auth/register/resend';

  const registrationId =
    '550e8400-e29b-41d4-a716-446655440000';

  const email = 'student@inspiria.edu.in';

  const oldOtpHash = 'a'.repeat(64);

  const newOtpHash = 'b'.repeat(64);

  const newOtp = '084729';

  const dto = {
    registrationId,
  };

  function makeRegistration() {
    return {
      id: registrationId,
      email,
      name: 'Test Student',
      passwordHash: '$argon2id$synthetic-test-hash',
      otpHash: oldOtpHash,
      usedOtpHashes: [oldOtpHash],
      expiresAt: new Date(Date.now() + 480_000),
      failedAttempts: 2,
      sendCount: 1,
      sendWindowStartedAt: new Date(
        Date.now() - 120_000,
      ),
      lastSentAt: new Date(
        Date.now() - 120_000,
      ),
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
    registrationVerification: {
      findUnique: jest.fn(),
    },
  };

  const security = {
    generateOtp: jest.fn(),
    hashOtp: jest.fn(),
    hashPassword: jest.fn(),
    getOtpExpiresAt: jest.fn(),
  };

  const emailService = {
    sendRegistrationOtp: jest.fn(),
  };

  // T012.11 — Mock durable rate-limit operations.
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

    // Mock the registration identity lookup.
    prisma.registrationVerification.findUnique
      .mockResolvedValue({ email });

    // Mock database transaction behavior.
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

    const registration = makeRegistration();

    tx.registrationVerification.findUnique
      .mockResolvedValue(registration);

    rateLimit.reserveEmail.mockResolvedValue({
      sendCount: 2,
      windowStartedAt:
        registration.sendWindowStartedAt,
    });

    tx.registrationVerification.update
      .mockResolvedValue({
        id: registrationId,
      });

    tx.user.findUnique.mockResolvedValue(null);

    security.generateOtp.mockReturnValue(newOtp);

    security.hashOtp.mockReturnValue(newOtpHash);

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

  it('should resend the verification code and return 202', async () => {
    const response = await request(
      app.getHttpServer(),
    )
      .post(endpoint)
      .send(dto)
      .expect(202);

    expect(response.body).toEqual({
      message: 'Verification code sent',
      registrationId,
      expiresIn: 600,
    });

    expect(
      emailService.sendRegistrationOtp,
    ).toHaveBeenCalledWith(
      email,
      newOtp,
    );
  });

  it('should replace the previous OTP hash and refresh expiry', async () => {
    await request(app.getHttpServer())
      .post(endpoint)
      .send(dto)
      .expect(202);

    const data =
      tx.registrationVerification.update
        .mock.calls[0][0].data;

    expect(data.otpHash).toBe(newOtpHash);

    expect(data.otpHash).not.toBe(oldOtpHash);

    expect(data.usedOtpHashes).toEqual({
      push: newOtpHash,
    });

    expect(data.sendCount).toBe(2);

    expect(
      data.expiresAt.getTime() -
      data.lastSentAt.getTime(),
    ).toBe(600_000);

    expect(security.hashOtp)
      .toHaveBeenCalledWith(
        registrationId,
        newOtp,
      );
  });

  it('should preserve the name, password and failed attempts', async () => {
    const registration = makeRegistration();

    tx.registrationVerification.findUnique
      .mockResolvedValue(registration);

    rateLimit.reserveEmail.mockResolvedValueOnce({
      sendCount: 2,
      windowStartedAt:
        registration.sendWindowStartedAt,
    });

    await request(app.getHttpServer())
      .post(endpoint)
      .send(dto)
      .expect(202);

    const data =
      tx.registrationVerification.update
        .mock.calls[0][0].data;

    expect(data).not.toHaveProperty('name');
    expect(data).not.toHaveProperty('email');
    expect(data).not.toHaveProperty('passwordHash');
    expect(data).not.toHaveProperty('failedAttempts');

    expect(data.sendWindowStartedAt).toEqual(
      registration.sendWindowStartedAt,
    );

    expect(security.hashPassword)
      .not.toHaveBeenCalled();

    expect(tx.user.create)
      .not.toHaveBeenCalled();
  });

  it('should lock the challenge before reading it and commit before sending', async () => {
    await request(app.getHttpServer())
      .post(endpoint)
      .send(dto)
      .expect(202);

    expect(rateLimit.lockEmail)
      .toHaveBeenCalledWith(tx, email);

    // Email lock must precede challenge row lock.
    expect(
      rateLimit.lockEmail
        .mock.invocationCallOrder[0],
    ).toBeLessThan(
      tx.$queryRaw.mock.invocationCallOrder[0],
    );

    // Challenge row lock must precede reading its state.
    expect(
      tx.$queryRaw.mock.invocationCallOrder[0],
    ).toBeLessThan(
      tx.registrationVerification.findUnique
        .mock.invocationCallOrder[0],
    );

    // Reserve an email send before updating the OTP.
    expect(
      rateLimit.reserveEmail
        .mock.invocationCallOrder[0],
    ).toBeLessThan(
      tx.registrationVerification.update
        .mock.invocationCallOrder[0],
    );

    // Persist the challenge before completing the transaction.
    expect(
      tx.registrationVerification.update
        .mock.invocationCallOrder[0],
    ).toBeLessThan(
      transactionCompleted
        .mock.invocationCallOrder[0],
    );

    // Send the email only after the transaction commits.
    expect(
      transactionCompleted
        .mock.invocationCallOrder[0],
    ).toBeLessThan(
      emailService.sendRegistrationOtp
        .mock.invocationCallOrder[0],
    );
  });

  it('should regenerate an OTP if it matches the previous code', async () => {
    security.generateOtp
      .mockReturnValueOnce('123456')
      .mockReturnValueOnce(newOtp);

    security.hashOtp
      .mockReturnValueOnce(oldOtpHash)
      .mockReturnValueOnce(newOtpHash);

    await request(app.getHttpServer())
      .post(endpoint)
      .send(dto)
      .expect(202);

    expect(security.generateOtp)
      .toHaveBeenCalledTimes(2);

    expect(
      emailService.sendRegistrationOtp,
    ).toHaveBeenCalledWith(
      email,
      newOtp,
    );
  });

  it('should reject resend if no distinct OTP can be generated', async () => {
    security.hashOtp.mockReturnValue(oldOtpHash);

    await request(app.getHttpServer())
      .post(endpoint)
      .send(dto)
      .expect(503);

    expect(security.generateOtp)
      .toHaveBeenCalledTimes(10);

    expect(tx.registrationVerification.update)
      .not.toHaveBeenCalled();

    expect(transactionCompleted)
      .not.toHaveBeenCalled();

    expect(emailService.sendRegistrationOtp)
      .not.toHaveBeenCalled();
  });

  it('should allow resend after the previous OTP expires', async () => {
    tx.registrationVerification.findUnique
      .mockResolvedValue({
        ...makeRegistration(),
        expiresAt: new Date(Date.now() - 1000),
        lastSentAt: new Date(Date.now() - 660_000),
        sendWindowStartedAt: new Date(
          Date.now() - 660_000,
        ),
      });

    await request(app.getHttpServer())
      .post(endpoint)
      .send(dto)
      .expect(202);

    expect(tx.registrationVerification.update)
      .toHaveBeenCalledTimes(1);
  });

  it('should reject resend during the 60-second cooldown', async () => {
    tx.registrationVerification.findUnique
      .mockResolvedValue({
        ...makeRegistration(),
        lastSentAt: new Date(
          Date.now() - 10_000,
        ),
      });

    rateLimit.reserveEmail.mockRejectedValueOnce(
      new HttpException(
        'Please wait before requesting another verification code',
        429,
      ),
    );

    await request(app.getHttpServer())
      .post(endpoint)
      .send(dto)
      .expect(429);

    expect(security.generateOtp)
      .not.toHaveBeenCalled();

    expect(tx.registrationVerification.update)
      .not.toHaveBeenCalled();

    expect(emailService.sendRegistrationOtp)
      .not.toHaveBeenCalled();
  });

  it('should allow the fifth verification email', async () => {
    tx.registrationVerification.findUnique
      .mockResolvedValue({
        ...makeRegistration(),
        sendCount: 4,
      });

    rateLimit.reserveEmail.mockResolvedValueOnce({
      sendCount: 5,
      windowStartedAt: new Date(
        Date.now() - 120_000,
      ),
    });

    await request(app.getHttpServer())
      .post(endpoint)
      .send(dto)
      .expect(202);

    expect(
      tx.registrationVerification.update,
    ).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          sendCount: 5,
        }),
      }),
    );
  });

  it('should reject the sixth send within the restricted window', async () => {
    tx.registrationVerification.findUnique
      .mockResolvedValue({
        ...makeRegistration(),
        sendCount: 5,
      });

    rateLimit.reserveEmail.mockRejectedValueOnce(
      new HttpException(
        'Verification email send limit reached',
        429,
      ),
    );

    await request(app.getHttpServer())
      .post(endpoint)
      .send(dto)
      .expect(429);

    expect(security.generateOtp)
      .not.toHaveBeenCalled();

    expect(tx.registrationVerification.update)
      .not.toHaveBeenCalled();

    expect(emailService.sendRegistrationOtp)
      .not.toHaveBeenCalled();
  });

  it('should use the renewed rolling-window send allowance', async () => {
    const previousSend = new Date(
      Date.now() - 3_700_000,
    );

    tx.registrationVerification.findUnique
      .mockResolvedValue({
        ...makeRegistration(),
        sendCount: 5,
        lastSentAt: previousSend,
        sendWindowStartedAt: previousSend,
      });

    rateLimit.reserveEmail.mockImplementationOnce(
      async (
        _tx: unknown,
        _key: string,
        issuedAt: Date,
      ) => ({
        sendCount: 1,
        windowStartedAt: issuedAt,
      }),
    );

    await request(app.getHttpServer())
      .post(endpoint)
      .send(dto)
      .expect(202);

    const data =
      tx.registrationVerification.update
        .mock.calls[0][0].data;

    expect(data.sendCount).toBe(1);

    expect(data.sendWindowStartedAt).toEqual(
      data.lastSentAt,
    );

    expect(data).not.toHaveProperty(
      'failedAttempts',
    );
  });

  it('should reject resend when the verification attempt limit is exhausted', async () => {
    tx.registrationVerification.findUnique
      .mockResolvedValue({
        ...makeRegistration(),
        failedAttempts: 5,
      });

    await request(app.getHttpServer())
      .post(endpoint)
      .send(dto)
      .expect(400);

    expect(rateLimit.reserveEmail)
      .not.toHaveBeenCalled();

    expect(security.generateOtp)
      .not.toHaveBeenCalled();

    expect(tx.registrationVerification.update)
      .not.toHaveBeenCalled();

    expect(emailService.sendRegistrationOtp)
      .not.toHaveBeenCalled();
  });

  it('should reject a nonexistent or consumed registration challenge', async () => {
    tx.$queryRaw.mockResolvedValue([]);

    await request(app.getHttpServer())
      .post(endpoint)
      .send(dto)
      .expect(400);

    expect(
      tx.registrationVerification.findUnique,
    ).not.toHaveBeenCalled();

    expect(rateLimit.reserveEmail)
      .not.toHaveBeenCalled();

    expect(emailService.sendRegistrationOtp)
      .not.toHaveBeenCalled();
  });

  it('should reject an unavailable registration record', async () => {
    tx.registrationVerification.findUnique
      .mockResolvedValue(null);

    await request(app.getHttpServer())
      .post(endpoint)
      .send(dto)
      .expect(400);

    expect(tx.registrationVerification.update)
      .not.toHaveBeenCalled();

    expect(rateLimit.reserveEmail)
      .not.toHaveBeenCalled();

    expect(emailService.sendRegistrationOtp)
      .not.toHaveBeenCalled();
  });

  it('should reject resend if the student account already exists', async () => {
    tx.user.findUnique.mockResolvedValue({
      id: 'existing-user',
    });

    await request(app.getHttpServer())
      .post(endpoint)
      .send(dto)
      .expect(409);

    expect(rateLimit.reserveEmail)
      .not.toHaveBeenCalled();

    expect(tx.registrationVerification.update)
      .not.toHaveBeenCalled();

    expect(emailService.sendRegistrationOtp)
      .not.toHaveBeenCalled();
  });

  it('should preserve the updated challenge when email delivery fails', async () => {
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

    expect(rateLimit.reserveEmail)
      .toHaveBeenCalledTimes(1);

    expect(tx.registrationVerification.update)
      .toHaveBeenCalledTimes(1);

    expect(transactionCompleted)
      .toHaveBeenCalledTimes(1);

    expect(tx.registrationVerification.delete)
      .not.toHaveBeenCalled();
  });

  it('should not send an email when updating the challenge fails', async () => {
    tx.registrationVerification.update
      .mockRejectedValue(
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

    expect(transactionCompleted)
      .not.toHaveBeenCalled();

    expect(emailService.sendRegistrationOtp)
      .not.toHaveBeenCalled();
  });

  it('should normalize the registration UUID case', async () => {
    await request(app.getHttpServer())
      .post(endpoint)
      .send({
        registrationId:
          registrationId.toUpperCase(),
      })
      .expect(202);

    expect(
      prisma.registrationVerification.findUnique,
    ).toHaveBeenCalledWith({
      where: {
        id: registrationId,
      },
      select: {
        email: true,
      },
    });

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

  it('should reject an invalid registration UUID', async () => {
    await request(app.getHttpServer())
      .post(endpoint)
      .send({
        registrationId: 'invalid-uuid',
      })
      .expect(400);

    expect(
      prisma.registrationVerification.findUnique,
    ).not.toHaveBeenCalled();

    expect(prisma.$transaction)
      .not.toHaveBeenCalled();
  });

  it('should reject unauthorized request fields', async () => {
    await request(app.getHttpServer())
      .post(endpoint)
      .send({
        ...dto,
        email: 'other@inspiria.edu.in',
        password: 'ReplacementPassword123!',
      })
      .expect(400);

    expect(
      prisma.registrationVerification.findUnique,
    ).not.toHaveBeenCalled();

    expect(prisma.$transaction)
      .not.toHaveBeenCalled();
  });

  it('should not expose sensitive registration credentials', async () => {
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
    expect(response.body).not.toHaveProperty('failedAttempts');
    expect(response.body).not.toHaveProperty('sendCount');
    expect(response.body).not.toHaveProperty('usedOtpHashes');
    expect(response.body).not.toHaveProperty('keyHash');
  });

  // T012.11 — Historical OTP reuse prevention.
  it('should prevent reuse of an older OTP', async () => {
    const olderHash = 'c'.repeat(64);

    tx.registrationVerification.findUnique
      .mockResolvedValue({
        ...makeRegistration(),
        usedOtpHashes: [
          olderHash,
          oldOtpHash,
        ],
      });

    security.generateOtp
      .mockReturnValueOnce('111111')
      .mockReturnValueOnce(newOtp);

    security.hashOtp
      .mockReturnValueOnce(olderHash)
      .mockReturnValueOnce(newOtpHash);

    await request(app.getHttpServer())
      .post(endpoint)
      .send(dto)
      .expect(202);

    expect(security.generateOtp)
      .toHaveBeenCalledTimes(2);

    expect(
      tx.registrationVerification.update,
    ).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          otpHash: newOtpHash,
          usedOtpHashes: {
            push: newOtpHash,
          },
        }),
      }),
    );

    expect(
      emailService.sendRegistrationOtp,
    ).toHaveBeenCalledWith(
      email,
      newOtp,
    );
  });
});
