
import {
  Injectable,
  BadRequestException,
  ConflictException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { EmailService } from '../email/email.service';
import { ResendRegistrationDto } from './dto/resend-registration.dto';
import {
  RegistrationSecurityService,
  REGISTRATION_OTP_EXPIRY_SECONDS,
} from './registration-security.service';
import {
  MAX_REGISTRATION_OTP_ATTEMPTS,
} from './registration.service';
import type {
  RegistrationInitiationResponse,
} from './registration.service';
import {
  RegistrationRateLimitService,
} from './registration-rate-limit.service';

@Injectable()
export class RegistrationResendService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly security: RegistrationSecurityService,
    private readonly emailService: EmailService,
    private readonly rateLimit: RegistrationRateLimitService,
  ) {}

  async resendRegistration(
    dto: ResendRegistrationDto,
  ): Promise<RegistrationInitiationResponse> {
    const registrationId =
      dto.registrationId.toLowerCase();

    const identity =
      await this.prisma.registrationVerification.findUnique({
        where: { id: registrationId },
        select: { email: true },
      });

    if (!identity) {
      throw new BadRequestException(
        'Invalid registration request',
      );
    }

    const delivery = await this.prisma.$transaction(
      async (tx) => {
        // Always lock email first, then challenge row.
        const keyHash =
          await this.rateLimit.lockEmail(
            tx,
            identity.email,
          );

        const lockedRows = await tx.$queryRaw<
          { id: string }[]
        >`
          SELECT "id"
          FROM "registration_verifications"
          WHERE "id" = ${registrationId}::uuid
          FOR UPDATE
        `;

        if (lockedRows.length === 0) {
          throw new BadRequestException(
            'Invalid registration request',
          );
        }

        const registration =
          await tx.registrationVerification.findUnique({
            where: { id: registrationId },
            select: {
              id: true,
              email: true,
              otpHash: true,
              usedOtpHashes: true,
              failedAttempts: true,
            },
          });

        if (
          !registration ||
          registration.email !== identity.email
        ) {
          throw new BadRequestException(
            'Invalid registration request',
          );
        }

        if (
          registration.failedAttempts >=
          MAX_REGISTRATION_OTP_ATTEMPTS
        ) {
          throw new BadRequestException(
            'Registration verification limit reached',
          );
        }

        if (
          registration.usedOtpHashes.length === 0
        ) {
          throw new BadRequestException(
            'Please restart registration after the previous code expires',
          );
        }

        const existingUser =
          await tx.user.findUnique({
            where: { email: registration.email },
            select: { id: true },
          });

        if (existingUser) {
          throw new ConflictException(
            'An account with this email already exists',
          );
        }

        const issuedAt =
          await this.rateLimit.now(tx);

        const reservation =
          await this.rateLimit.reserveEmail(
            tx,
            keyHash,
            issuedAt,
          );

        const previousHashes = new Set([
          registration.otpHash,
          ...registration.usedOtpHashes,
        ]);

        let otp = '';
        let otpHash = '';
        let replacementFound = false;

        for (
          let attempt = 0;
          attempt < 10;
          attempt++
        ) {
          otp = this.security.generateOtp();

          otpHash = this.security.hashOtp(
            registration.id,
            otp,
          );

          if (!previousHashes.has(otpHash)) {
            replacementFound = true;
            break;
          }
        }

        if (!replacementFound) {
          throw new ServiceUnavailableException(
            'Unable to generate a new verification code',
          );
        }

        await tx.registrationVerification.update({
          where: { id: registration.id },
          data: {
            otpHash,
            usedOtpHashes: {
              push: otpHash,
            },
            expiresAt:
              this.security.getOtpExpiresAt(issuedAt),
            lastSentAt: issuedAt,
            sendCount: reservation.sendCount,
            sendWindowStartedAt:
              reservation.windowStartedAt,
          },
          select: {
            id: true,
          },
        });

        return {
          registrationId: registration.id,
          email: registration.email,
          otp,
        };
      },
      {
        maxWait: 10000,
        timeout: 10000,
      },
    );

    try {
      await this.emailService.sendRegistrationOtp(
        delivery.email,
        delivery.otp,
      );
    } catch {
      throw new ServiceUnavailableException(
        'Unable to send verification email',
      );
    }

    return {
      message: 'Verification code sent',
      registrationId: delivery.registrationId,
      expiresIn: REGISTRATION_OTP_EXPIRY_SECONDS,
    };
  }
}
