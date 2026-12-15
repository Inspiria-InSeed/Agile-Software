/**
 * FILE GUIDE
 * Reads the dedicated OTP HMAC key from the environment and validates its format before
 * use.
 */

export function getRegistrationOtpKey(): Buffer {
  const secret = process.env.REGISTRATION_OTP_SECRET;
  if (!secret ||
    secret.length !== 64 ||
    !/^[a-fA-F0-9]{64}$/.test(secret)) {
    throw new Error('REGISTRATION_OTP_SECRET must contain 64 hexadecimal characters');
  }
  return Buffer.from(secret, 'hex');
}
