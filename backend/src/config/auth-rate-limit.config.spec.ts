/**
 * TEST GUIDE
 * Automated tests for auth rate limit.config. Covered suite: Authentication rate-limit
 * configuration. Arrange inputs/mocks, execute the behavior and assert the expected result.
 * These tests document the existing contract; they do not change the application.
 */


import {
  getAuthRateLimitConfig,
  AUTH_IP_WINDOW_MS,
  PASSWORD_LOGIN_LIMIT,
  PASSWORD_LOGIN_WINDOW_MS,
  GOOGLE_LOGIN_LIMIT,
  GOOGLE_LOGIN_WINDOW_MS,
  GOOGLE_LINK_LIMIT,
  GOOGLE_LINK_WINDOW_MS,
  AUTH_RATE_EVENT_RETENTION_MS,
  AUTH_RATE_CLEANUP_BATCH_SIZE,
} from './auth-rate-limit.config';

describe('Authentication rate-limit configuration', () => {
  const validSecret =
    'abcdef0123456789'.repeat(4);

  const validEnv: NodeJS.ProcessEnv = {
    AUTH_RATE_LIMIT_SECRET:
      validSecret,

    AUTH_IP_REQUESTS_PER_MINUTE:
      '30',

    JWT_SECRET:
      'ab'.repeat(32),

    REGISTRATION_OTP_SECRET:
      'cd'.repeat(32),

    REGISTRATION_RATE_LIMIT_SECRET:
      'ef'.repeat(32),
  };

  it('should return the approved rate-limit configuration', () => {
    expect(
      getAuthRateLimitConfig(validEnv),
    ).toEqual({
      secret: Buffer.from(
        validSecret,
        'hex',
      ),

      ipLimit: 30,
      ipWindowMs: 60_000,

      passwordLoginLimit: 10,
      passwordLoginWindowMs: 900_000,

      googleLoginLimit: 10,
      googleLoginWindowMs: 900_000,

      googleLinkLimit: 5,
      googleLinkWindowMs: 900_000,

      retentionMs: 86_400_000,

      cleanupBatchSize: 1000,
    });
  });

  it('should decode the rate-limit secret into 32 bytes', () => {
    const config =
      getAuthRateLimitConfig(validEnv);

    expect(config.secret)
      .toHaveLength(32);
  });

  it.each([
    undefined,
    '',
    'weak-secret',
    'replace-with-64-character-hex-secret',
    'a'.repeat(63),
    'a'.repeat(65),
    'g'.repeat(64),
    ` ${validSecret}`,
    `${validSecret} `,
    `${validSecret}\n`,
  ])('should reject an invalid rate-limit secret', (
    secret,
  ) => {
    expect(() =>
      getAuthRateLimitConfig({
        ...validEnv,
        AUTH_RATE_LIMIT_SECRET:
          secret,
      }),
    ).toThrow(
      'AUTH_RATE_LIMIT_SECRET must contain 64 hexadecimal characters',
    );
  });

  it('should accept uppercase hexadecimal secrets', () => {
    const config =
      getAuthRateLimitConfig({
        ...validEnv,
        AUTH_RATE_LIMIT_SECRET:
          validSecret.toUpperCase(),
      });

    expect(config.secret).toEqual(
      Buffer.from(
        validSecret,
        'hex',
      ),
    );
  });

  it.each([
    'JWT_SECRET',
    'REGISTRATION_OTP_SECRET',
    'REGISTRATION_RATE_LIMIT_SECRET',
  ])('should reject reuse of %s', (
    variable,
  ) => {
    expect(() =>
      getAuthRateLimitConfig({
        ...validEnv,
        [variable]: validSecret,
      }),
    ).toThrow(
      'AUTH_RATE_LIMIT_SECRET must be independent of other authentication secrets',
    );
  });

  it('should reject secret reuse regardless of hexadecimal case', () => {
    expect(() =>
      getAuthRateLimitConfig({
        ...validEnv,
        JWT_SECRET:
          validSecret.toUpperCase(),
      }),
    ).toThrow(
      'AUTH_RATE_LIMIT_SECRET must be independent of other authentication secrets',
    );
  });

  it('should default to thirty IP requests per minute', () => {
    const config =
      getAuthRateLimitConfig({
        ...validEnv,
        AUTH_IP_REQUESTS_PER_MINUTE:
          undefined,
      });

    expect(config.ipLimit)
      .toBe(30);
  });

  it.each([
    '1',
    '30',
    '100',
    '500',
    '1000',
  ])('should accept the IP request limit %s', (
    limit,
  ) => {
    const config =
      getAuthRateLimitConfig({
        ...validEnv,
        AUTH_IP_REQUESTS_PER_MINUTE:
          limit,
      });

    expect(config.ipLimit)
      .toBe(Number(limit));
  });

  it.each([
    '',
    '0',
    '-1',
    '1001',
    '1.5',
    '30.0',
    '3e1',
    '030',
    '+30',
    ' 30',
    '30 ',
    '30\n',
    'Infinity',
    'NaN',
    'invalid',
  ])('should reject the invalid IP request limit %j', (
    limit,
  ) => {
    expect(() =>
      getAuthRateLimitConfig({
        ...validEnv,
        AUTH_IP_REQUESTS_PER_MINUTE:
          limit,
      }),
    ).toThrow(
      'AUTH_IP_REQUESTS_PER_MINUTE must be an integer between 1 and 1000',
    );
  });

  it('should define the approved IP rolling window', () => {
    expect(AUTH_IP_WINDOW_MS)
      .toBe(60_000);
  });

  it('should define the approved password login policy', () => {
    expect(PASSWORD_LOGIN_LIMIT)
      .toBe(10);

    expect(PASSWORD_LOGIN_WINDOW_MS)
      .toBe(900_000);
  });

  it('should define the approved Google login policy', () => {
    expect(GOOGLE_LOGIN_LIMIT)
      .toBe(10);

    expect(GOOGLE_LOGIN_WINDOW_MS)
      .toBe(900_000);
  });

  it('should define the approved Google linking policy', () => {
    expect(GOOGLE_LINK_LIMIT)
      .toBe(5);

    expect(GOOGLE_LINK_WINDOW_MS)
      .toBe(900_000);
  });

  it('should define a twenty-four-hour retention period', () => {
    expect(
      AUTH_RATE_EVENT_RETENTION_MS,
    ).toBe(86_400_000);
  });

  it('should retain events longer than every rate-limit window', () => {
    const longestWindow = Math.max(
      AUTH_IP_WINDOW_MS,
      PASSWORD_LOGIN_WINDOW_MS,
      GOOGLE_LOGIN_WINDOW_MS,
      GOOGLE_LINK_WINDOW_MS,
    );

    expect(
      AUTH_RATE_EVENT_RETENTION_MS,
    ).toBeGreaterThan(longestWindow);
  });

  it('should define a bounded cleanup batch size', () => {
    expect(
      AUTH_RATE_CLEANUP_BATCH_SIZE,
    ).toBe(1000);
  });

  it('should not weaken the account limits in development', () => {
    const config =
      getAuthRateLimitConfig({
        ...validEnv,
        NODE_ENV: 'development',
      });

    expect(config.passwordLoginLimit)
      .toBe(10);

    expect(config.googleLoginLimit)
      .toBe(10);

    expect(config.googleLinkLimit)
      .toBe(5);
  });

  it('should not modify the supplied environment', () => {
    const environment = {
      ...validEnv,
    };

    const original = {
      ...environment,
    };

    getAuthRateLimitConfig(
      environment,
    );

    expect(environment)
      .toEqual(original);
  });
});
