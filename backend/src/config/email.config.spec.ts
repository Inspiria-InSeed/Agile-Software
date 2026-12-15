/**
 * TEST GUIDE
 * Automated tests for email.config. Covered suite: EmailConfig. Arrange inputs/mocks,
 * execute the behavior and assert the expected result. These tests document the existing
 * contract; they do not change the application.
 */

import { getEmailConfig } from './email.config';

describe('EmailConfig', () => {
  const originalEnv = process.env;
  beforeEach(() => {
    process.env = {
      ...originalEnv,
      SMTP_HOST: 'smtp.gmail.com',
      SMTP_PORT: '465',
      SMTP_SECURE: 'true',
      SMTP_USER: 'developer@gmail.com',
      SMTP_PASS: 'synthetic-test-password',
      SMTP_FROM: 'iNSEED Agile <developer@gmail.com>',
    };
  });
  afterEach(() => {
    process.env = originalEnv;
  });
  it('should load valid SMTP configuration', () => {
    expect(getEmailConfig()).toEqual({
      host: 'smtp.gmail.com',
      port: 465,
      secure: true,
      user: 'developer@gmail.com',
      pass: 'synthetic-test-password',
      from: 'iNSEED Agile <developer@gmail.com>',
    });
  });
  it('should reject a missing SMTP host', () => {
    delete process.env.SMTP_HOST;
    expect(() => getEmailConfig()).toThrow('SMTP_HOST is missing or invalid');
  });
  it('should reject an invalid SMTP host', () => {
    process.env.SMTP_HOST = 'invalid host';
    expect(() => getEmailConfig()).toThrow('SMTP_HOST is missing or invalid');
  });
  it('should reject an unsupported SMTP port', () => {
    process.env.SMTP_PORT = '25';
    expect(() => getEmailConfig()).toThrow('SMTP_PORT must be 465 or 587');
  });
  it('should reject an invalid secure setting', () => {
    process.env.SMTP_SECURE = 'invalid';
    expect(() => getEmailConfig()).toThrow('SMTP_SECURE must be true or false');
  });
  it('should require implicit TLS on port 465', () => {
    process.env.SMTP_SECURE = 'false';
    expect(() => getEmailConfig()).toThrow('SMTP port 465 requires SMTP_SECURE=true');
  });
  it('should reject implicit TLS on port 587', () => {
    process.env.SMTP_PORT = '587';
    expect(() => getEmailConfig()).toThrow('SMTP port 587 requires SMTP_SECURE=false');
  });
  it('should accept STARTTLS-compatible configuration', () => {
    process.env.SMTP_PORT = '587';
    process.env.SMTP_SECURE = 'false';
    const config = getEmailConfig();
    expect(config.port).toBe(587);
    expect(config.secure).toBe(false);
  });
  it('should reject an invalid SMTP email address', () => {
    process.env.SMTP_USER = 'invalid-email';
    expect(() => getEmailConfig()).toThrow('SMTP_USER is missing or invalid');
  });
  it('should reject a missing SMTP password', () => {
    delete process.env.SMTP_PASS;
    expect(() => getEmailConfig()).toThrow('SMTP_PASS is missing or invalid');
  });
  it('should reject a placeholder SMTP password', () => {
    process.env.SMTP_PASS = 'replace-with-app-password';
    expect(() => getEmailConfig()).toThrow('SMTP_PASS is missing or invalid');
  });
  it('should reject a missing SMTP sender', () => {
    delete process.env.SMTP_FROM;
    expect(() => getEmailConfig()).toThrow('SMTP_FROM is missing or invalid');
  });
  it('should reject line breaks in the SMTP sender', () => {
    process.env.SMTP_FROM =
      'developer@gmail.com\r\nBcc: test@example.com';
    expect(() => getEmailConfig()).toThrow('SMTP_FROM is missing or invalid');
  });
});
