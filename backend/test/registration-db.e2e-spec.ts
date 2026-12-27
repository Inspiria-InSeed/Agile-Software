/**
 * TEST GUIDE
 * End-to-end tests for registration db. Arrange inputs/mocks, execute the behavior and
 * assert the expected result. These tests document the existing contract; they do not
 * change the application.
 */


import {
  INestApplication,
  ValidationPipe,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  createHmac,
  randomBytes,
  randomUUID,
} from 'node:crypto';
import argon2 from 'argon2';
import request from 'supertest';

import { Prisma } from '../src/generated/prisma/client';
import { PrismaService } from '../src/prisma/prisma.service';
import { EmailService } from '../src/email/email.service';
import { HttpExceptionFilter } from '../src/common/filters/http-exception.filter';
import { RegistrationModule } from '../src/auth/registration.module';
import { RegistrationSecurityService } from '../src/auth/registration-security.service';
import { RegistrationService } from '../src/auth/registration.service';
import { RegistrationRateLimitService } from '../src/auth/registration-rate-limit.service';

jest.setTimeout(60_000);

const runDatabaseTests =
  process.env.RUN_REGISTRATION_DB_TESTS === '1';

const describeDatabase = runDatabaseTests
  ? describe
  : describe.skip;

describeDatabase(
  'Registration PostgreSQL integration',
  () => {
    let app: INestApplication;
    let prisma: PrismaService;
    let security: RegistrationSecurityService;

    const originalEnv = process.env;

    const rateSecret = randomBytes(32);

    const ownedEmails = new Set<string>();

    const endpoint = '/api/auth/register';

    const password = 'IntegrationPassword123!';

    const sendRegistrationOtp = jest.fn();

    const allowedHost =
      'ep-royal-lake-bevnlqvz.c-9.us-east-2.aws.neon.tech';

    function rateKey(
      scope: string,
      value: string,
    ): string {
      return createHmac(
        'sha256',
        rateSecret,
      )
        .update(
          JSON.stringify([scope, value]),
        )
        .digest('hex');
    }

    function emailKey(email: string): string {
      return rateKey(
        'registration-email:v1',
        email,
      );
    }

    async function newEmail(): Promise<string> {
      const email =
        `registration-test-${randomUUID()}@inspiria.edu.in`;

      const user = await prisma.user.findUnique({
        where: { email },
      });

      const challenge =
        await prisma.registrationVerification.findUnique({
          where: { email },
        });

      if (user || challenge) {
        throw new Error(
          'Unexpected integration test email collision',
        );
      }

      ownedEmails.add(email);

      return email;
    }

    function registrationDto(email: string) {
      return {
        name: 'Integration Test Student',
        email,
        password,
        confirmPassword: password,
      };
    }

    async function initiate(email: string) {
      const response = await request(
        app.getHttpServer(),
      )
        .post(endpoint)
        .send(registrationDto(email))
        .expect(202);

      return {
        registrationId:
          response.body.registrationId as string,
        otp: latestOtp(email),
      };
    }

    function latestOtp(email: string): string {
      const calls =
        sendRegistrationOtp.mock.calls.filter(
          ([recipient]) => recipient === email,
        );

      const last = calls[calls.length - 1];

      if (!last) {
        throw new Error(
          'No verification email was recorded',
        );
      }

      return last[1] as string;
    }

    function wrongOtp(otp: string): string {
      return otp === '000000'
        ? '000001'
        : '000000';
    }

    async function databaseNow(): Promise<Date> {
      const rows = await prisma.$queryRaw<
        { now: Date }[]
      >`
        SELECT clock_timestamp() AS "now"
      `;

      return rows[0].now;
    }

    // Simulate elapsed time without waiting
    // for real cooldown and expiry periods.
    async function ageChallenge(
      email: string,
      registrationId: string,
      minutes: number,
    ): Promise<Date> {
      if (!ownedEmails.has(email)) {
        throw new Error(
          'Refusing to modify a non-test registration',
        );
      }

      const now = await databaseNow();

      const issuedAt = new Date(
        now.getTime() - minutes * 60_000,
      );

      await prisma.$transaction(
        async (tx) => {
          await tx.registrationVerification.update({
            where: {
              id: registrationId,
              email,
            },
            data: {
              lastSentAt: issuedAt,
              sendWindowStartedAt: issuedAt,
              expiresAt: new Date(
                issuedAt.getTime() + 600_000,
              ),
            },
          });

          await tx.registrationRateEvent.updateMany({
            where: {
              keyHash: emailKey(email),
            },
            data: {
              occurredAt: issuedAt,
            },
          });
        },
      );

      return issuedAt;
    }

    async function cleanup() {
      if (!prisma) {
        return;
      }

      const emails = [...ownedEmails];

      const keys = [
        ...emails.map(emailKey),
        rateKey(
          'registration-ip:v1',
          '127.0.0.1',
        ),
        rateKey(
          'registration-ip:v1',
          '::1',
        ),
      ];

      // Never clear complete database tables.
      // Delete only test-owned records and keys.
      await prisma.$transaction(
        async (tx) => {
          if (emails.length > 0) {
            await tx.registrationVerification.deleteMany({
              where: {
                email: {
                  in: emails,
                },
              },
            });

            await tx.user.deleteMany({
              where: {
                email: {
                  in: emails,
                },
              },
            });
          }

          await tx.registrationRateEvent.deleteMany({
            where: {
              keyHash: {
                in: keys,
              },
            },
          });
        },
      );

      ownedEmails.clear();
    }

    beforeAll(async () => {
      const databaseUrl =
        process.env.DATABASE_URL;

      if (!databaseUrl) {
        throw new Error(
          'DATABASE_URL is required',
        );
      }

      const url = new URL(databaseUrl);

      // Prevent execution against shared
      // integration or production databases.
      if (
        url.hostname !== allowedHost ||
        url.pathname !== '/neondb' ||
        (
          url.searchParams.has('schema') &&
          url.searchParams.get('schema') !== 'public'
        )
      ) {
        throw new Error(
          'Registration integration tests require the approved isolated Neon database',
        );
      }

      // Use unique test-only secrets.
      // These never replace the application's
      // persistent deployment secrets.
      process.env = {
        ...originalEnv,
        NODE_ENV: 'test',
        REGISTRATION_OTP_SECRET:
          randomBytes(32).toString('hex'),
        REGISTRATION_RATE_LIMIT_SECRET:
          rateSecret.toString('hex'),
        REGISTRATION_IP_REQUESTS_PER_MINUTE:
          '10',
      };

      const moduleRef =
        await Test.createTestingModule({
          imports: [
            RegistrationModule,
          ],
        })
          .overrideProvider(EmailService)
          .useValue({
            sendRegistrationOtp,
          })
          .compile();

      prisma =
        moduleRef.get(PrismaService);

      security =
        moduleRef.get(
          RegistrationSecurityService,
        );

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

      // Confirm the migrated tables are accessible.
      await prisma.registrationRateEvent.count();
      await prisma.registrationVerification.count();
    });

    beforeEach(() => {
      sendRegistrationOtp.mockReset();

      sendRegistrationOtp.mockResolvedValue(
        undefined,
      );
    });

    afterEach(async () => {
      await cleanup();
    });

    afterAll(async () => {
      try {
        await cleanup();
      } finally {
        try {
          if (app) {
            await app.close();
          }
        } finally {
          process.env = originalEnv;
        }
      }
    });

    // TEST 01
    it('should persist a secure temporary challenge without creating a user', async () => {
      const email = await newEmail();

      const result = await initiate(email);

      const challenge =
        await prisma.registrationVerification.findUniqueOrThrow({
          where: {
            id: result.registrationId,
          },
        });

      expect(challenge.email).toBe(email);

      expect(challenge.passwordHash)
        .toMatch(/^\$argon2id\$/);

      expect(
        await argon2.verify(
          challenge.passwordHash,
          password,
        ),
      ).toBe(true);

      expect(challenge.otpHash)
        .not.toBe(result.otp);

      expect(challenge.otpHash)
        .toMatch(/^[a-f0-9]{64}$/);

      expect(challenge.usedOtpHashes)
        .toEqual([challenge.otpHash]);

      expect(
        security.verifyOtp(
          result.registrationId,
          result.otp,
          challenge.otpHash,
        ),
      ).toBe(true);

      expect(challenge.sendCount).toBe(1);

      expect(challenge.failedAttempts).toBe(0);

      expect(
        await prisma.user.findUnique({
          where: { email },
        }),
      ).toBeNull();

      expect(
        await prisma.registrationRateEvent.count({
          where: {
            keyHash: emailKey(email),
          },
        }),
      ).toBe(1);
    });

    // TEST 02
    it('should create an active student and consume the verification challenge', async () => {
      const email = await newEmail();

      const result = await initiate(email);

      const response = await request(
        app.getHttpServer(),
      )
        .post(`${endpoint}/verify`)
        .send(result)
        .expect(201);

      expect(response.body).toMatchObject({
        email,
        globalRole: 'STUDENT',
        status: 'ACTIVE',
      });

      expect(response.body)
        .not.toHaveProperty('passwordHash');

      expect(response.body)
        .not.toHaveProperty('googleSubject');

      expect(response.body)
        .not.toHaveProperty('otpHash');

      const user =
        await prisma.user.findUniqueOrThrow({
          where: { email },
        });

      expect(user.globalRole).toBe('STUDENT');
      expect(user.status).toBe('ACTIVE');
      expect(user.googleSubject).toBeNull();

      expect(
        await argon2.verify(
          user.passwordHash!,
          password,
        ),
      ).toBe(true);

      expect(
        await prisma.registrationVerification.findUnique({
          where: {
            id: result.registrationId,
          },
        }),
      ).toBeNull();

      // Rate history survives challenge deletion.
      expect(
        await prisma.registrationRateEvent.count({
          where: {
            keyHash: emailKey(email),
          },
        }),
      ).toBe(1);

      await request(app.getHttpServer())
        .post(`${endpoint}/verify`)
        .send(result)
        .expect(400);
    });

    // TEST 03
    it('should reject duplicate registration without modifying the existing challenge', async () => {
      const email = await newEmail();

      const result = await initiate(email);

      const before =
        await prisma.registrationVerification.findUniqueOrThrow({
          where: {
            id: result.registrationId,
          },
        });

      await request(app.getHttpServer())
        .post(endpoint)
        .send({
          ...registrationDto(email),
          name: 'Replacement Name',
          password: 'ReplacementPassword123!',
          confirmPassword:
            'ReplacementPassword123!',
        })
        .expect(409);

      const after =
        await prisma.registrationVerification.findUniqueOrThrow({
          where: {
            id: result.registrationId,
          },
        });

      expect(after.passwordHash)
        .toBe(before.passwordHash);

      expect(after.name).toBe(before.name);

      expect(after.otpHash)
        .toBe(before.otpHash);

      expect(sendRegistrationOtp)
        .toHaveBeenCalledTimes(1);
    });

    // TEST 04
    it('should persist five incorrect attempts and reject exhausted challenges', async () => {
      const email = await newEmail();

      const result = await initiate(email);

      for (
        let attempt = 1;
        attempt <= 5;
        attempt++
      ) {
        await request(app.getHttpServer())
          .post(`${endpoint}/verify`)
          .send({
            registrationId:
              result.registrationId,
            otp: wrongOtp(result.otp),
          })
          .expect(400);

        const challenge =
          await prisma.registrationVerification.findUniqueOrThrow({
            where: {
              id: result.registrationId,
            },
          });

        expect(challenge.failedAttempts)
          .toBe(attempt);
      }

      await request(app.getHttpServer())
        .post(`${endpoint}/verify`)
        .send(result)
        .expect(400);

      await request(app.getHttpServer())
        .post(`${endpoint}/resend`)
        .send({
          registrationId:
            result.registrationId,
        })
        .expect(400);

      expect(
        await prisma.user.findUnique({
          where: { email },
        }),
      ).toBeNull();

      expect(sendRegistrationOtp)
        .toHaveBeenCalledTimes(1);
    });

    // TEST 05
    it('should enforce cooldown and invalidate the old OTP after resend', async () => {
      const email = await newEmail();

      const result = await initiate(email);

      await request(app.getHttpServer())
        .post(`${endpoint}/resend`)
        .send({
          registrationId:
            result.registrationId,
        })
        .expect(429);

      // Record one incorrect verification.
      await request(app.getHttpServer())
        .post(`${endpoint}/verify`)
        .send({
          registrationId:
            result.registrationId,
          otp: wrongOtp(result.otp),
        })
        .expect(400);

      await ageChallenge(
        email,
        result.registrationId,
        2,
      );

      await request(app.getHttpServer())
        .post(`${endpoint}/resend`)
        .send({
          registrationId:
            result.registrationId,
        })
        .expect(202);

      const newOtp = latestOtp(email);

      expect(newOtp).not.toBe(result.otp);

      const challenge =
        await prisma.registrationVerification.findUniqueOrThrow({
          where: {
            id: result.registrationId,
          },
        });

      expect(challenge.failedAttempts).toBe(1);

      expect(challenge.sendCount).toBe(2);

      expect(challenge.usedOtpHashes)
        .toHaveLength(2);

      await request(app.getHttpServer())
        .post(`${endpoint}/verify`)
        .send(result)
        .expect(400);

      await request(app.getHttpServer())
        .post(`${endpoint}/verify`)
        .send({
          registrationId:
            result.registrationId,
          otp: newOtp,
        })
        .expect(201);
    });

    // TEST 06
    it('should allow only one concurrent registration for an email', async () => {
      const email = await newEmail();

      const responses = await Promise.all([
        request(app.getHttpServer())
          .post(endpoint)
          .send(registrationDto(email)),

        request(app.getHttpServer())
          .post(endpoint)
          .send(registrationDto(email)),
      ]);

      const statuses =
        responses.map(
          (response) => response.status,
        ).sort((a, b) => a - b);

      expect(statuses).toEqual([202, 409]);

      expect(
        await prisma.registrationVerification.count({
          where: { email },
        }),
      ).toBe(1);

      expect(
        await prisma.registrationRateEvent.count({
          where: {
            keyHash: emailKey(email),
          },
        }),
      ).toBe(1);

      expect(sendRegistrationOtp)
        .toHaveBeenCalledTimes(1);
    });

    // TEST 07
    it('should allow only one concurrent verification to create an account', async () => {
      const email = await newEmail();

      const result = await initiate(email);

      const responses = await Promise.all([
        request(app.getHttpServer())
          .post(`${endpoint}/verify`)
          .send(result),

        request(app.getHttpServer())
          .post(`${endpoint}/verify`)
          .send(result),
      ]);

      const statuses =
        responses.map(
          (response) => response.status,
        ).sort((a, b) => a - b);

      expect(statuses).toEqual([201, 400]);

      expect(
        await prisma.user.count({
          where: { email },
        }),
      ).toBe(1);

      expect(
        await prisma.registrationVerification.count({
          where: { email },
        }),
      ).toBe(0);
    });

    // TEST 08
    it('should allow only one concurrent OTP resend', async () => {
      const email = await newEmail();

      const result = await initiate(email);

      await ageChallenge(
        email,
        result.registrationId,
        2,
      );

      const body = {
        registrationId:
          result.registrationId,
      };

      const responses = await Promise.all([
        request(app.getHttpServer())
          .post(`${endpoint}/resend`)
          .send(body),

        request(app.getHttpServer())
          .post(`${endpoint}/resend`)
          .send(body),
      ]);

      const statuses =
        responses.map(
          (response) => response.status,
        ).sort((a, b) => a - b);

      expect(statuses).toEqual([202, 429]);

      const challenge =
        await prisma.registrationVerification.findUniqueOrThrow({
          where: {
            id: result.registrationId,
          },
        });

      expect(challenge.sendCount).toBe(2);

      expect(
        await prisma.registrationRateEvent.count({
          where: {
            keyHash: emailKey(email),
          },
        }),
      ).toBe(2);

      expect(sendRegistrationOtp)
        .toHaveBeenCalledTimes(2);
    });

    // TEST 09
    it('should recover an expired registration without resetting send history', async () => {
      const email = await newEmail();

      const first = await initiate(email);

      await ageChallenge(
        email,
        first.registrationId,
        11,
      );

      // An expired OTP cannot activate an account.
      await request(app.getHttpServer())
        .post(`${endpoint}/verify`)
        .send(first)
        .expect(400);

      const second = await initiate(email);

      expect(second.registrationId)
        .not.toBe(first.registrationId);

      const challenge =
        await prisma.registrationVerification.findUniqueOrThrow({
          where: {
            id: second.registrationId,
          },
        });

      expect(challenge.sendCount).toBe(2);

      expect(
        await prisma.registrationVerification.findUnique({
          where: {
            id: first.registrationId,
          },
        }),
      ).toBeNull();

      expect(
        await prisma.registrationRateEvent.count({
          where: {
            keyHash: emailKey(email),
          },
        }),
      ).toBe(2);

      await request(app.getHttpServer())
        .post(`${endpoint}/verify`)
        .send(first)
        .expect(400);
    });

    // TEST 10
    it('should enforce the rolling-hour send limit across registration restarts', async () => {
      const email = await newEmail();

      const first = await initiate(email);

      const oldest = await ageChallenge(
        email,
        first.registrationId,
        11,
      );

      const now = await databaseNow();

      // Add four historical send reservations.
      // Together with the initial send, there
      // are five sends in the current window.
      await prisma.registrationRateEvent.createMany({
        data: [9, 7, 5, 3].map(
          (minutes) => ({
            keyHash: emailKey(email),
            occurredAt: new Date(
              now.getTime() -
              minutes * 60_000,
            ),
          }),
        ),
      });

      await request(app.getHttpServer())
        .post(endpoint)
        .send(registrationDto(email))
        .expect(429);

      // Rejected restart must not delete
      // the previous challenge.
      expect(
        await prisma.registrationVerification.findUnique({
          where: {
            id: first.registrationId,
          },
        }),
      ).not.toBeNull();

      expect(sendRegistrationOtp)
        .toHaveBeenCalledTimes(1);

      // Move the oldest reservation outside
      // the rolling one-hour window.
      await prisma.registrationRateEvent.updateMany({
        where: {
          keyHash: emailKey(email),
          occurredAt: oldest,
        },
        data: {
          occurredAt: new Date(
            now.getTime() - 61 * 60_000,
          ),
        },
      });

      const second = await initiate(email);

      const challenge =
        await prisma.registrationVerification.findUniqueOrThrow({
          where: {
            id: second.registrationId,
          },
        });

      expect(challenge.sendCount).toBe(5);

      expect(
        await prisma.registrationRateEvent.count({
          where: {
            keyHash: emailKey(email),
          },
        }),
      ).toBe(5);
    });

    // TEST 11
    it('should roll back challenge replacement and send reservation when password hashing fails', async () => {
      const email = await newEmail();

      const first = await initiate(email);

      await ageChallenge(
        email,
        first.registrationId,
        11,
      );

      // Inject a failure after the old challenge
      // is deleted and a new send is reserved.
      const hashSpy = jest.spyOn(
        security,
        'hashPassword',
      ).mockRejectedValueOnce(
        new Error('Injected hashing failure'),
      );

      try {
        await request(app.getHttpServer())
          .post(endpoint)
          .send(registrationDto(email))
          .expect(500);
      } finally {
        hashSpy.mockRestore();
      }

      // PostgreSQL must restore the old challenge.
      expect(
        await prisma.registrationVerification.findUnique({
          where: {
            id: first.registrationId,
          },
        }),
      ).not.toBeNull();

      // PostgreSQL must undo the send reservation.
      expect(
        await prisma.registrationRateEvent.count({
          where: {
            keyHash: emailKey(email),
          },
        }),
      ).toBe(1);

      expect(sendRegistrationOtp)
        .toHaveBeenCalledTimes(1);

      expect(
        await prisma.user.count({
          where: { email },
        }),
      ).toBe(0);
    });

    // TEST 12
    it('should retain send history after SMTP failure and permit safe recovery', async () => {
      const email = await newEmail();

      sendRegistrationOtp.mockRejectedValueOnce(
        new Error('Injected SMTP failure'),
      );

      await request(app.getHttpServer())
        .post(endpoint)
        .send(registrationDto(email))
        .expect(503);

      const challenge =
        await prisma.registrationVerification.findUniqueOrThrow({
          where: { email },
        });

      expect(
        await prisma.registrationRateEvent.count({
          where: {
            keyHash: emailKey(email),
          },
        }),
      ).toBe(1);

      // An immediate restart must fail.
      await request(app.getHttpServer())
        .post(endpoint)
        .send(registrationDto(email))
        .expect(409);

      // The user can restart after expiry.
      await ageChallenge(
        email,
        challenge.id,
        11,
      );

      const recovered = await initiate(email);

      const replacement =
        await prisma.registrationVerification.findUniqueOrThrow({
          where: {
            id: recovered.registrationId,
          },
        });

      expect(replacement.sendCount).toBe(2);

      expect(recovered.registrationId)
        .not.toBe(challenge.id);
    });

    // TEST 13
    it('should enforce the actual IP guard even when forwarded headers are changed', async () => {
      // Test-only IP allowance: 10 requests/min.
      // Invalid requests must also be counted.
      for (
        let attempt = 0;
        attempt < 9;
        attempt++
      ) {
        await request(app.getHttpServer())
          .post(endpoint)
          .set(
            'X-Forwarded-For',
            `192.0.2.${attempt + 1}`,
          )
          .send({})
          .expect(400);
      }

      // Two requests compete for the last slot.
      const responses = await Promise.all([
        request(app.getHttpServer())
          .post(endpoint)
          .set(
            'X-Forwarded-For',
            '192.0.2.100',
          )
          .send({}),

        request(app.getHttpServer())
          .post(endpoint)
          .set(
            'X-Forwarded-For',
            '192.0.2.101',
          )
          .send({}),
      ]);

      const statuses =
        responses.map(
          (response) => response.status,
        ).sort((a, b) => a - b);

      expect(statuses).toEqual([400, 429]);

      expect(sendRegistrationOtp)
        .not.toHaveBeenCalled();
    });

    // TEST 14
    it('should reject Google-token registration and unauthorized account roles', async () => {
      const email = await newEmail();

      await request(app.getHttpServer())
        .post(endpoint)
        .send({
          idToken: 'synthetic-google-token',
        })
        .expect(400);

      await request(app.getHttpServer())
        .post(endpoint)
        .send({
          ...registrationDto(email),
          globalRole: 'TEACHER',
          status: 'ACTIVE',
        })
        .expect(400);

      expect(
        await prisma.user.count({
          where: { email },
        }),
      ).toBe(0);

      expect(
        await prisma.registrationVerification.count({
          where: { email },
        }),
      ).toBe(0);

      expect(sendRegistrationOtp)
        .not.toHaveBeenCalled();
    });

    // TEST 15
    it('should roll back account creation and OTP consumption when the verification transaction fails', async () => {
      const email = await newEmail();

      const result = await initiate(email);

      const before =
        await prisma.registrationVerification.findUniqueOrThrow({
          where: {
            id: result.registrationId,
          },
        });

      // Use a real PostgreSQL transaction, but
      // inject a failure immediately before commit.
      const failingPrisma = {
        $transaction: async (
          callback: (
            tx: Prisma.TransactionClient,
          ) => Promise<unknown>,
          options?: {
            maxWait?: number;
            timeout?: number;
          },
        ) =>
          prisma.$transaction(
            async (tx) => {
              const createdUser =
                await callback(tx);

              expect(createdUser).toMatchObject({
                email,
                globalRole: 'STUDENT',
                status: 'ACTIVE',
              });

              throw new Error(
                'Injected verification transaction failure',
              );
            },
            options,
          ),
      } as unknown as PrismaService;

      const rollbackService =
        new RegistrationService(
          failingPrisma,
          security,
          app.get(EmailService),
          app.get(RegistrationRateLimitService),
        );

      await expect(
        rollbackService.verifyRegistration(
          result,
        ),
      ).rejects.toThrow(
        'Injected verification transaction failure',
      );

      // Account creation must be rolled back.
      expect(
        await prisma.user.count({
          where: { email },
        }),
      ).toBe(0);

      // OTP consumption must also be rolled back.
      const restoredChallenge =
        await prisma.registrationVerification.findUniqueOrThrow({
          where: {
            id: result.registrationId,
          },
        });

      expect(restoredChallenge.otpHash)
        .toBe(before.otpHash);

      expect(restoredChallenge.passwordHash)
        .toBe(before.passwordHash);

      expect(restoredChallenge.failedAttempts)
        .toBe(before.failedAttempts);

      // The restored OTP must remain usable.
      await request(app.getHttpServer())
        .post(`${endpoint}/verify`)
        .send(result)
        .expect(201);

      expect(
        await prisma.user.count({
          where: { email },
        }),
      ).toBe(1);

      expect(
        await prisma.registrationVerification.count({
          where: { email },
        }),
      ).toBe(0);
    });
  },
);
