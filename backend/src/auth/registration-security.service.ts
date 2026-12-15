/**
 * FILE GUIDE
 * Password hashing and OTP utilities. Argon2id protects passwords; a keyed HMAC protects
 * the short OTP; constant-time comparison verifies it without storing plaintext codes.
 */


import { Injectable } from '@nestjs/common';
import {
  createHmac,
  randomInt,
  timingSafeEqual,
} from 'node:crypto';
import argon2 from 'argon2';
import { getRegistrationOtpKey } from '../config/registration-otp.config';

export const REGISTRATION_OTP_EXPIRY_SECONDS = 600;

@Injectable()
export class RegistrationSecurityService {
  private readonly otpKey = getRegistrationOtpKey();

  // Hash the plaintext password with Argon2id before storing it.
  hashPassword(password: string): Promise<string> {
    return argon2.hash(password, {
      type: argon2.argon2id,
    });
  }

  // Generate an unpredictable six-digit decimal code, retaining leading zeros.
  generateOtp(): string {
    return randomInt(0, 1_000_000)
      .toString()
      .padStart(6, '0');
  }

  // Compute a keyed digest bound to this registration ID and OTP.
  hashOtp(
    registrationId: string,
    otp: string,
  ): string {
    if (!this.isValidOtp(otp)) {
      throw new Error('Invalid OTP format');
    }

    const payload = JSON.stringify([
      'registration-otp:v1',
      registrationId.toLowerCase(),
      otp,
    ]);

    return createHmac('sha256', this.otpKey)
      .update(payload, 'utf8')
      .digest('hex');
  }

  // Compare the submitted code digest with the stored digest in constant time.
  verifyOtp(
    registrationId: string,
    otp: string,
    storedHash: string,
  ): boolean {
    if (!this.isValidOtp(otp)) {
      return false;
    }

    if (
      typeof storedHash !== 'string' ||
      storedHash.length !== 64 ||
      !/^[a-f0-9]{64}$/.test(storedHash)
    ) {
      return false;
    }

    const generatedHash = this.hashOtp(
      registrationId,
      otp,
    );

    return timingSafeEqual(
      Buffer.from(generatedHash, 'hex'),
      Buffer.from(storedHash, 'hex'),
    );
  }

  // Compute the challenge expiry from its issue time.
  getOtpExpiresAt(
    issuedAt: Date = new Date(),
  ): Date {
    return new Date(
      issuedAt.getTime() +
      REGISTRATION_OTP_EXPIRY_SECONDS * 1000,
    );
  }

  // Check whether the challenge expiry has been reached.
  isOtpExpired(
    expiresAt: Date,
    now: Date = new Date(),
  ): boolean {
    return now.getTime() >= expiresAt.getTime();
  }

  // Require exactly six decimal digits.
  private isValidOtp(otp: string): boolean {
    return (
      typeof otp === 'string' &&
      otp.length === 6 &&
      /^[0-9]{6}$/.test(otp)
    );
  }
}
