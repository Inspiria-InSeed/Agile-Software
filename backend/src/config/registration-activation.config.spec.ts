/**
 * TEST GUIDE
 * Automated tests for registration activation.config. Covered suite: Registration
 * activation configuration. Arrange inputs/mocks, execute the behavior and assert the
 * expected result. These tests document the existing contract; they do not change the
 * application.
 */

import { isRegistrationEnabled } from './registration-activation.config';

describe('Registration activation configuration', () => {
  it.each([
    {},
    {
      NODE_ENV: 'development',
    },
    {
      NODE_ENV: 'production',
    },
    {
      NODE_ENV: 'development',
      REGISTRATION_ENABLED: 'false',
    },
    {
      NODE_ENV: 'production',
      REGISTRATION_ENABLED: 'false',
    },
  ])('should keep registration disabled for %j', (env) => {
    expect(isRegistrationEnabled(env)).toBe(false);
  });
  it('should enable registration when explicitly enabled in development', () => {
    expect(isRegistrationEnabled({
      NODE_ENV: 'development',
      REGISTRATION_ENABLED: 'true',
    })).toBe(true);
  });
  it.each([
    undefined,
    'test',
    'integration',
    'production',
    'staging',
  ])('should reject registration activation in environment %s', (environment) => {
    expect(() => isRegistrationEnabled({
      NODE_ENV: environment,
      REGISTRATION_ENABLED: 'true',
    })).toThrow('Registration can currently be enabled only in development');
  });
  it.each([
    '',
    'TRUE',
    '1',
    'yes',
  ])('should reject invalid activation flag %s', (flag) => {
    expect(() => isRegistrationEnabled({
      NODE_ENV: 'development',
      REGISTRATION_ENABLED: flag,
    })).toThrow('REGISTRATION_ENABLED must be true or false');
  });
});
