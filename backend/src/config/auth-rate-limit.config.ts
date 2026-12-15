/**
 * FILE GUIDE
 * Authentication attempt-limit constants and environment validation. Reads a dedicated
 * rate-limit secret and rejects invalid configuration.
 */


export const AUTH_IP_WINDOW_MS = 60_000;

export const PASSWORD_LOGIN_LIMIT = 10;

export const PASSWORD_LOGIN_WINDOW_MS =
  15 * 60 * 1000;

export const GOOGLE_LOGIN_LIMIT = 10;

export const GOOGLE_LOGIN_WINDOW_MS =
  15 * 60 * 1000;

export const GOOGLE_LINK_LIMIT = 5;

export const GOOGLE_LINK_WINDOW_MS =
  15 * 60 * 1000;

export const AUTH_RATE_EVENT_RETENTION_MS =
  24 * 60 * 60 * 1000;

export const AUTH_RATE_CLEANUP_BATCH_SIZE =
  1000;

export interface AuthRateLimitConfig {
  secret: Buffer;
  ipLimit: number;
  ipWindowMs: number;
  passwordLoginLimit: number;
  passwordLoginWindowMs: number;
  googleLoginLimit: number;
  googleLoginWindowMs: number;
  googleLinkLimit: number;
  googleLinkWindowMs: number;
  retentionMs: number;
  cleanupBatchSize: number;
}

export function getAuthRateLimitConfig(
  env: NodeJS.ProcessEnv = process.env,
): AuthRateLimitConfig {
  const secret =
    env.AUTH_RATE_LIMIT_SECRET;

  if (
    !secret ||
    secret.length !== 64 ||
    !/^[a-fA-F0-9]{64}$/.test(secret)
  ) {
    throw new Error(
      'AUTH_RATE_LIMIT_SECRET must contain 64 hexadecimal characters',
    );
  }

  const normalizedSecret =
    secret.toLowerCase();

  // Authentication rate limiting must use
  // an independent cryptographic secret.
  const otherSecrets = [
    env.JWT_SECRET,
    env.REGISTRATION_OTP_SECRET,
    env.REGISTRATION_RATE_LIMIT_SECRET,
  ];

  if (
    otherSecrets.some(
      (value) =>
        value?.toLowerCase() ===
        normalizedSecret,
    )
  ) {
    throw new Error(
      'AUTH_RATE_LIMIT_SECRET must be independent of other authentication secrets',
    );
  }

  const rawIpLimit =
    env.AUTH_IP_REQUESTS_PER_MINUTE ??
    '30';

  const ipLimit = Number(rawIpLimit);

  if (
    !/^[1-9][0-9]*$/.test(rawIpLimit) ||
    rawIpLimit !== String(ipLimit) ||
    !Number.isSafeInteger(ipLimit) ||
    ipLimit < 1 ||
    ipLimit > 1000
  ) {
    throw new Error(
      'AUTH_IP_REQUESTS_PER_MINUTE must be an integer between 1 and 1000',
    );
  }

  return {
    secret: Buffer.from(secret, 'hex'),

    ipLimit,

    ipWindowMs:
      AUTH_IP_WINDOW_MS,

    passwordLoginLimit:
      PASSWORD_LOGIN_LIMIT,

    passwordLoginWindowMs:
      PASSWORD_LOGIN_WINDOW_MS,

    googleLoginLimit:
      GOOGLE_LOGIN_LIMIT,

    googleLoginWindowMs:
      GOOGLE_LOGIN_WINDOW_MS,

    googleLinkLimit:
      GOOGLE_LINK_LIMIT,

    googleLinkWindowMs:
      GOOGLE_LINK_WINDOW_MS,

    retentionMs:
      AUTH_RATE_EVENT_RETENTION_MS,

    cleanupBatchSize:
      AUTH_RATE_CLEANUP_BATCH_SIZE,
  };
}
