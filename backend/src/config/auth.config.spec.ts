/**
 * TEST GUIDE
 * Automated tests for auth.config. Covered suite: Authentication configuration. Arrange
 * inputs/mocks, execute the behavior and assert the expected result. These tests document
 * the existing contract; they do not change the application.
 */

import { getAuthConfig, ACCESS_TOKEN_TTL_SECONDS, REFRESH_IDLE_TTL_SECONDS, SESSION_MAX_TTL_SECONDS, } from './auth.config';

describe('Authentication configuration', () => {
  const validSecret = '0123456789abcdef'.repeat(4);
  const validEnv: NodeJS.ProcessEnv = {
    JWT_SECRET: validSecret,
    JWT_EXPIRES_IN: '15m',
  };
  it('should return valid authentication configuration', () => {
    const config = getAuthConfig(validEnv);
    expect(config).toEqual({
      jwtSecret: Buffer.from(validSecret, 'hex'),
      jwtAlgorithm: 'HS256',
      jwtIssuer: 'inseed-agile-api',
      jwtAudience: 'inseed-agile',
      accessTokenTtlSeconds: 900,
      refreshIdleTtlSeconds: 604800,
      sessionMaxTtlSeconds: 2592000,
    });
  });
  it('should decode the JWT signing key into 32 bytes', () => {
    const config = getAuthConfig(validEnv);
    expect(config.jwtSecret.length)
      .toBe(32);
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
  ])('should reject an invalid signing secret: %s', (secret) => {
    expect(() => getAuthConfig({
      ...validEnv,
      JWT_SECRET: secret,
    })).toThrow('JWT_SECRET must contain 64 hexadecimal characters');
  });
  it('should accept uppercase hexadecimal signing keys', () => {
    const config = getAuthConfig({
      ...validEnv,
      JWT_SECRET: validSecret.toUpperCase(),
    });
    expect(config.jwtSecret).toEqual(Buffer.from(validSecret, 'hex'));
  });
  it('should use the approved access token lifetime by default', () => {
    const config = getAuthConfig({
      JWT_SECRET: validSecret,
    });
    expect(config.accessTokenTtlSeconds)
      .toBe(900);
  });
  it.each([
    '',
    '0',
    '900',
    '5m',
    '30m',
    '1h',
    '7d',
    'invalid',
  ])('should reject an unapproved access token lifetime: %s', (expiresIn) => {
    expect(() => getAuthConfig({
      ...validEnv,
      JWT_EXPIRES_IN: expiresIn,
    })).toThrow('JWT_EXPIRES_IN must be 15m');
  });
  it('should define a fifteen-minute access token lifetime', () => {
    expect(ACCESS_TOKEN_TTL_SECONDS)
      .toBe(900);
  });
  it('should define a seven-day refresh inactivity limit', () => {
    expect(REFRESH_IDLE_TTL_SECONDS)
      .toBe(604800);
  });
  it('should define a thirty-day maximum session lifetime', () => {
    expect(SESSION_MAX_TTL_SECONDS)
      .toBe(2592000);
  });
  it('should enforce the correct ordering of token and session lifetimes', () => {
    expect(ACCESS_TOKEN_TTL_SECONDS)
      .toBeLessThan(REFRESH_IDLE_TTL_SECONDS);
    expect(REFRESH_IDLE_TTL_SECONDS)
      .toBeLessThan(SESSION_MAX_TTL_SECONDS);
  });
  it('should not modify the supplied environment configuration', () => {
    const environment = {
      ...validEnv,
    };
    const original = {
      ...environment,
    };
    getAuthConfig(environment);
    expect(environment)
      .toEqual(original);
  });
});
