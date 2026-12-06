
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
import {
  RegistrationSecurityService,
  REGISTRATION_OTP_EXPIRY_SECONDS,
} from './registration-security.service';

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

  async initiateRegistration(
    dto: ManualRegisterDto,
  ): Promise<RegistrationInitiationResponse> {
    const email = dto.email.trim().toLowerCase();
    const name = dto.name.trim();

    // Ensure the input is compatible with database constraints.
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

    // Generate the temporary registration credentials.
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

    // Persist the challenge before attempting email delivery.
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
      // Retain the challenge because SMTP delivery may be
      // uncertain. Recovery must enforce the send limits.
      throw new ServiceUnavailableException(
        'Unable to send verification email',
      );
    }

    // Return only the approved public response fields.
    return {
      message: 'Verification code sent',
      registrationId,
      expiresIn: REGISTRATION_OTP_EXPIRY_SECONDS,
    };
  }
}
