
import {
  Injectable,
  BadRequestException,
  ConflictException,
  ServiceUnavailableException,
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
  ) {}

  // T012.07 — Initiate student registration.
  async initiateRegistration(
    dto: ManualRegisterDto,
  ): Promise<RegistrationInitiationResponse> {
    const email = dto.email.trim().toLowerCase();
    const name = dto.name.trim();

    // Ensure input is compatible with database constraints.
    if (
      !/^[^@\s]+@inspiria\.edu\.in$/.test(email) ||
      email.includes('\u0000') ||
      name.includes('\u0000')
    ) {
      throw new BadRequestException(
        'Invalid registration details',
      );
    }

    // Prevent registration of an existing account.
    const existingUser = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });

    if (existingUser) {
      throw new ConflictException(
        'An account with this email already exists',
      );
    }

    // Never overwrite another pending registration.
    const existingRegistration =
      await this.prisma.registrationVerification.findUnique({
        where: { email },
        select: { id: true },
      });

    if (existingRegistration) {
      throw new ConflictException(
        'A registration request already exists for this email',
      );
    }

    // Generate temporary registration credentials.
    const passwordHash = await this.security.hashPassword(
      dto.password,
    );

    const registrationId = randomUUID();

    const otp = this.security.generateOtp();

    const otpHash = this.security.hashOtp(
      registrationId,
      otp,
    );

    const issuedAt = new Date();

    const expiresAt =
      this.security.getOtpExpiresAt(issuedAt);

    // Persist the challenge before email delivery.
    try {
      await this.prisma.registrationVerification.create({
        data: {
          id: registrationId,
          email,
          name,
          passwordHash,
          otpHash,
          expiresAt,
          failedAttempts: 0,
          sendCount: 1,
          sendWindowStartedAt: issuedAt,
          lastSentAt: issuedAt,
        },
        select: {
          id: true,
        },
      });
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

    // Send the original OTP, never the stored hash.
    try {
      await this.emailService.sendRegistrationOtp(
        email,
        otp,
      );
    } catch {
      // Retain the challenge because delivery may be
      // uncertain. Recovery must enforce send limits.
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

  // T012.08 — Verify OTP and create student account.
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

          // Reject expired OTPs.
          if (
            this.security.isOtpExpired(
              registration.expiresAt,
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

          // Recheck account existence.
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

          // Consume the registration challenge.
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

      // Throw only after the transaction has completed.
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
