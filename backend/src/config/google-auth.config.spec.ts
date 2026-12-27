/**
 * TEST GUIDE
 * Automated tests for google auth.config. Covered suite: GoogleAuthConfig. Arrange
 * inputs/mocks, execute the behavior and assert the expected result. These tests document
 * the existing contract; they do not change the application.
 */

import { getGoogleAuthConfig } from './google-auth.config';

describe('GoogleAuthConfig', () => {
  const originalEnv = process.env;
  beforeEach(() => {
    process.env = {
      ...originalEnv,
      NODE_ENV: 'development',
      GOOGLE_CLIENT_ID: '123456789-test.apps.googleusercontent.com',
      GOOGLE_ALLOWED_DOMAIN: 'inspiria.edu.in',
      GOOGLE_DEV_ALLOWED_EMAIL: 'developer@gmail.com',
    };
  });
  afterEach(() => {
    process.env = originalEnv;
  });
  it('should load valid Google authentication config', () => {
    const config = getGoogleAuthConfig();
    expect(config.allowedDomain).toBe('inspiria.edu.in');
    expect(config.devAllowedEmail).toBe('developer@gmail.com');
  });
  it('should reject a missing client ID', () => {
    delete process.env.GOOGLE_CLIENT_ID;
    expect(() => getGoogleAuthConfig()).toThrow('GOOGLE_CLIENT_ID is missing or invalid');
  });
  it('should reject an invalid institutional domain', () => {
    process.env.GOOGLE_ALLOWED_DOMAIN = 'gmail.com';
    expect(() => getGoogleAuthConfig()).toThrow('GOOGLE_ALLOWED_DOMAIN is missing or invalid');
  });
  it('should reject an invalid development email', () => {
    process.env.GOOGLE_DEV_ALLOWED_EMAIL = 'invalid-email';
    expect(() => getGoogleAuthConfig()).toThrow('GOOGLE_DEV_ALLOWED_EMAIL is invalid');
  });
  it.each(['production', 'test', 'integration'])('should disable development email in %s', (environment) => {
    process.env.NODE_ENV = environment;
    expect(getGoogleAuthConfig().devAllowedEmail).toBeNull();
  });
});
