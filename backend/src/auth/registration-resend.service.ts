
import {
  Injectable,
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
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

export const REGISTRATION_RESEND_COOLDOWN_MS = 60_000;

export const REGISTRATION_SEND_WINDOW_MS = 3_600_000;

export const MAX_REGISTRATION_OTP_SENDS = 5;

@Injectable()
export class RegistrationResendService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly security: RegistrationSecurityService,
    private readonly emailService: EmailService,
  ) {}

  async resendRegistration(
    dto: ResendRegistrationDto,
  ): Promise<RegistrationInitiationResponse> {
    const registrationId =
      dto.registrationId.toLowerCase();

    const delivery = await this.prisma.$transaction(
      async (tx) => {
        // Serialize verification and resend operations.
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
            where: {
              id: registrationId,
            },
            select: {
              id: true,
              email: true,
              otpHash: true,
              failedAttempts: true,
              sendCount: true,
              sendWindowStartedAt: true,
              lastSentAt: true,
            },
          });

        if (!registration) {
          throw new BadRequestException(
            'Invalid registration request',
          );
        }

        // Resending must not bypass the verification limit.
        if (
          registration.failedAttempts >=
          MAX_REGISTRATION_OTP_ATTEMPTS
        ) {
          throw new BadRequestException(
            'Registration verification limit reached',
          );
        }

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

        const issuedAt = new Date();

        const elapsedSinceLastSend =
          issuedAt.getTime() -
          registration.lastSentAt.getTime();

        // Enforce the 60-second resend cooldown.
        if (
          elapsedSinceLastSend <
          REGISTRATION_RESEND_COOLDOWN_MS
        ) {
          throw new HttpException(
            'Please wait before requesting another verification code',
            HttpStatus.TOO_MANY_REQUESTS,
          );
        }

        // Conservative send-window reset.
        // Durable rolling-window enforcement follows in T012.11.
        const resetWindow =
          elapsedSinceLastSend >=
          REGISTRATION_SEND_WINDOW_MS;

        const currentSendCount = resetWindow
          ? 0
          : registration.sendCount;

        if (
          currentSendCount >=
          MAX_REGISTRATION_OTP_SENDS
        ) {
          throw new HttpException(
            'Verification email send limit reached',
            HttpStatus.TOO_MANY_REQUESTS,
          );
        }

        // Generate a code different from the current OTP.
        let otp = '';
        let otpHash = '';
        let replacementFound = false;

        for (let attempt = 0; attempt < 10; attempt++) {
          otp = this.security.generateOtp();

          otpHash = this.security.hashOtp(
            registration.id,
            otp,
          );

          if (otpHash !== registration.otpHash) {
            replacementFound = true;
            break;
          }
        }

        if (!replacementFound) {
          throw new ServiceUnavailableException(
            'Unable to generate a new verification code',
          );
        }

        const expiresAt =
          this.security.getOtpExpiresAt(issuedAt);

        // Replace the OTP before sending it.
        // Never modify the password, name or failed attempts.
        await tx.registrationVerification.update({
          where: {
            id: registration.id,
          },
          data: {
            otpHash,
            expiresAt,
            lastSentAt: issuedAt,
            sendCount: currentSendCount + 1,
            sendWindowStartedAt: resetWindow
              ? issuedAt
              : registration.sendWindowStartedAt,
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

    // Send only after the database transaction commits.
    try {
      await this.emailService.sendRegistrationOtp(
        delivery.email,
        delivery.otp,
      );
    } catch {
      // Preserve the reservation because delivery may
      // have succeeded despite an SMTP error.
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
