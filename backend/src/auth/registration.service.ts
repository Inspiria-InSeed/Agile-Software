
import {
  Injectable,
  BadRequestException,
  ConflictException,
  ServiceUnavailableException,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma } from '../generated/prisma/client';
import { EmailService } from '../email/email.service';
import { ManualRegisterDto } from './dto/manual-register.dto';
import { VerifyRegistrationDto } from './dto/verify-registration.dto';
import {
  RegistrationSecurityService,
  REGISTRATION_OTP_EXPIRY_SECONDS,
} from './registration-security.service';
import {
  RegistrationRateLimitService,
  EMAIL_SEND_WINDOW_MS,
} from './registration-rate-limit.service';

export const MAX_REGISTRATION_OTP_ATTEMPTS = 5;

export interface RegistrationInitiationResponse {
  message: string;
  registrationId: string;
  expiresIn: number;
}

@Injectable()
export class RegistrationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly security: RegistrationSecurityService,
    private readonly emailService: EmailService,
    private readonly rateLimit: RegistrationRateLimitService,
  ) {}

  async initiateRegistration(
    dto: ManualRegisterDto,
  ): Promise<RegistrationInitiationResponse> {
    const email = dto.email.trim().toLowerCase();
    const name = dto.name.trim();

    // Reject invalid database text and malformed Unicode.
    if (
      !/^[^@\s]+@inspiria\.edu\.in$/.test(email) ||
      email.includes('\u0000') ||
      name.includes('\u0000') ||
      /[\uD800-\uDFFF]/u.test(email) ||
      /[\uD800-\uDFFF]/u.test(name) ||
      /[\uD800-\uDFFF]/u.test(dto.password)
    ) {
      throw new BadRequestException(
        'Invalid registration details',
      );
    }

    // Generate temporary verification credentials.
    const registrationId = randomUUID();

    const otp = this.security.generateOtp();

    const otpHash = this.security.hashOtp(
      registrationId,
      otp,
    );

    try {
      await this.prisma.$transaction(
        async (tx) => {
          // Acquire the email-scoped transaction lock.
          const keyHash =
            await this.rateLimit.lockEmail(
              tx,
              email,
            );

          // Lock any existing verification record.
          await tx.$queryRaw`
            SELECT "id"
            FROM "registration_verifications"
            WHERE "email" = ${email}
            FOR UPDATE
          `;

          // Prevent registration of an existing account.
          const existingUser =
            await tx.user.findUnique({
              where: {
                email,
              },
              select: {
                id: true,
              },
            });

          if (existingUser) {
            throw new ConflictException(
              'An account with this email already exists',
            );
          }

          const existingRegistration =
            await tx.registrationVerification.findUnique({
              where: {
                email,
              },
              select: {
                id: true,
                expiresAt: true,
                lastSentAt: true,
                usedOtpHashes: true,
              },
            });

          // Use the database clock for consistent expiry calculations.
          const issuedAt =
            await this.rateLimit.now(tx);

          if (existingRegistration) {
            // Never overwrite an active registration.
            if (
              existingRegistration.expiresAt.getTime() >
              issuedAt.getTime()
            ) {
              throw new ConflictException(
                'A registration request already exists for this email',
              );
            }

            // Legacy challenges have incomplete send history.
            // Require a full quiet hour before replacement.
            if (
              existingRegistration.usedOtpHashes.length === 0 &&
              issuedAt.getTime() -
                existingRegistration.lastSentAt.getTime() <
                EMAIL_SEND_WINDOW_MS
            ) {
              throw new HttpException(
                'Please wait before restarting registration',
                HttpStatus.TOO_MANY_REQUESTS,
              );
            }

            // Remove expired challenges without removing rate-limit history.
            await tx.registrationVerification.delete({
              where: {
                id: existingRegistration.id,
              },
              select: {
                id: true,
              },
            });
          }

          // Reserve a send within the rolling-hour limit.
          const reservation =
            await this.rateLimit.reserveEmail(
              tx,
              keyHash,
              issuedAt,
            );

          // Hash the password only after security checks.
          const passwordHash =
            await this.security.hashPassword(
              dto.password,
            );

          const expiresAt =
            this.security.getOtpExpiresAt(
              issuedAt,
            );

          // Persist the challenge and historical OTP hash.
          await tx.registrationVerification.create({
            data: {
              id: registrationId,
              email,
              name,
              passwordHash,
              otpHash,
              usedOtpHashes: [otpHash],
              expiresAt,
              failedAttempts: 0,
              sendCount: reservation.sendCount,
              sendWindowStartedAt:
                reservation.windowStartedAt,
              lastSentAt: issuedAt,
            },
            select: {
              id: true,
            },
          });
        },
        {
          maxWait: 10000,
          timeout: 10000,
        },
      );
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'A registration request already exists for this email',
        );
      }

      throw error;
    }

    // Send the OTP only after the transaction commits.
    try {
      await this.emailService.sendRegistrationOtp(
        email,
        otp,
      );
    } catch {
      // Preserve the challenge and send reservation
      // because SMTP delivery may be uncertain.
      throw new ServiceUnavailableException(
        'Unable to send verification email',
      );
    }

    return {
      message: 'Verification code sent',
      registrationId,
      expiresIn: REGISTRATION_OTP_EXPIRY_SECONDS,
    };
  }

  async verifyRegistration(
    dto: VerifyRegistrationDto,
  ) {
    const registrationId =
      dto.registrationId.toLowerCase();

    try {
      const user = await this.prisma.$transaction(
        async (tx) => {
          // Lock the challenge before reading its state.
          const lockedRows = await tx.$queryRaw<
            { id: string }[]
          >`
            SELECT "id"
            FROM "registration_verifications"
            WHERE "id" = ${registrationId}::uuid
            FOR UPDATE
          `;

          if (lockedRows.length === 0) {
            return null;
          }

          const registration =
            await tx.registrationVerification.findUnique({
              where: {
                id: registrationId,
              },
              select: {
                id: true,
                email: true,
                name: true,
                passwordHash: true,
                otpHash: true,
                expiresAt: true,
                failedAttempts: true,
              },
            });

          if (!registration) {
            return null;
          }

          // Reject exhausted verification challenges.
          if (
            registration.failedAttempts >=
            MAX_REGISTRATION_OTP_ATTEMPTS
          ) {
            return null;
          }

          // Read the database clock after acquiring the challenge lock.
          const verificationTime =
            await this.rateLimit.now(tx);

          // Reject expired OTPs using the authoritative database clock.
          if (
            this.security.isOtpExpired(
              registration.expiresAt,
              verificationTime,
            )
          ) {
            return null;
          }

          // Compare the submitted OTP securely.
          const validOtp = this.security.verifyOtp(
            registration.id,
            dto.otp,
            registration.otpHash,
          );

          if (!validOtp) {
            await tx.registrationVerification.update({
              where: {
                id: registration.id,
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

            // Return instead of throwing so the failed
            // attempt is committed to the database.
            return null;
          }

          // Recheck account existence before creating the user.
          const existingUser = await tx.user.findUnique({
            where: {
              email: registration.email,
            },
            select: {
              id: true,
            },
          });

          if (existingUser) {
            throw new ConflictException(
              'An account with this email already exists',
            );
          }

          // Create the verified student account.
          const createdUser = await tx.user.create({
            data: {
              email: registration.email,
              name: registration.name,
              passwordHash: registration.passwordHash,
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

          // Consume the registration challenge within the same transaction.
          await tx.registrationVerification.delete({
            where: {
              id: registration.id,
            },
            select: {
              id: true,
            },
          });

          return createdUser;
        },
        {
          maxWait: 10000,
          timeout: 10000,
        },
      );

      // Throw only after the transaction completes
      // to preserve committed failed verification attempts.
      if (!user) {
        throw new BadRequestException(
          'Invalid or expired verification code',
        );
      }

      return user;
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'An account with this email already exists',
        );
      }

      throw error;
    }
  }
}
